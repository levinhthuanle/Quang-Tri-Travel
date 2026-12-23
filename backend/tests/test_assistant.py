"""Trip assistant (feature 007): knowledge chunks, engine extensions (must-visit places, multi-day trips), providers
(mocked clients) and the chat API with a fake model provider and an in-memory retriever (no network)."""

import json
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest

from app.core.config import get_settings
from app.models import AssistantConversation, AssistantMessage, Place, PlaceImage, Stay, User
from app.modules.assistant import llm, retrieval, service
from app.modules.assistant.knowledge import fold, place_chunks, restaurant_chunk, split_paragraphs, stay_chunk
from app.modules.assistant.llm import AnthropicProvider, ProviderError, SapAiCoreProvider
from app.modules.assistant.retrieval import SearchHit
from app.modules.recommendations import RecommendationInput, generate_recommendation, generate_trip
from tests.factories import make_area, make_restaurant, make_user

# --- fakes ------------------------------------------------------------------------------------------------------------


def text_message(text: str, *, citations: list[dict] | None = None, stop: str = "end_turn") -> list[dict]:
    events = [
        {"type": "message_start", "message": {"usage": {"input_tokens": 100, "cache_read_input_tokens": 50}}},
        {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": "", "citations": []}},
    ]
    half = len(text) // 2
    events.append({"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": text[:half]}})
    for citation in citations or []:
        events.append(
            {"type": "content_block_delta", "index": 0, "delta": {"type": "citations_delta", "citation": citation}}
        )
    events.append({"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": text[half:]}})
    events += [
        {"type": "content_block_stop", "index": 0},
        {"type": "message_delta", "delta": {"stop_reason": stop}, "usage": {"output_tokens": 20}},
        {"type": "message_stop"},
    ]
    return events


def tool_message(name: str, tool_input: dict | str, *, tool_id: str = "toolu_1", preface: str = "") -> list[dict]:
    events = [{"type": "message_start", "message": {"usage": {"input_tokens": 100}}}]
    index = 0
    if preface:
        events += [
            {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}},
            {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": preface}},
            {"type": "content_block_stop", "index": 0},
        ]
        index = 1
    partial = tool_input if isinstance(tool_input, str) else json.dumps(tool_input, ensure_ascii=False)
    events += [
        {
            "type": "content_block_start",
            "index": index,
            "content_block": {"type": "tool_use", "id": tool_id, "name": name, "input": {}},
        },
        {"type": "content_block_delta", "index": index, "delta": {"type": "input_json_delta", "partial_json": partial}},
        {"type": "content_block_stop", "index": index},
        {"type": "message_delta", "delta": {"stop_reason": "tool_use"}, "usage": {"output_tokens": 30}},
        {"type": "message_stop"},
    ]
    return events


class FakeProvider:
    name = "fake"
    model = "fake-model"

    def __init__(self, *scripted, error: ProviderError | None = None, repeat_last: bool = False):
        self.scripted = list(scripted)
        self.calls: list[dict] = []
        self.error = error
        self.repeat_last = repeat_last

    def stream(self, *, system, tools, messages):
        self.calls.append({"system": system, "tools": tools, "messages": json.loads(json.dumps(messages))})
        if self.error:
            raise self.error
        if self.repeat_last and len(self.scripted) == 1:
            yield from self.scripted[0]
            return
        yield from self.scripted.pop(0)


class FakeRetriever:
    def __init__(self, hits: list[SearchHit]):
        self.hits = hits
        self.queries: list[tuple] = []

    def search(self, query, *, kinds=None, area_slug=None, limit=6):
        self.queries.append((query, kinds, area_slug, limit))
        return [hit for hit in self.hits if not kinds or hit.kind in kinds][:limit]


def hit(kind="place", slug="dia-dao-vinh-moc", title="Địa Đạo Vịnh Mốc", text="Địa đạo dài 2.034 m.", **extra):
    href = {"place": f"/places/{slug}", "restaurant": f"/restaurants/{slug}"}.get(kind)
    return SearchHit(
        kind=kind,
        slug=slug,
        title=title,
        area_slug=extra.get("area_slug", "cua-tung-vinh-linh"),
        area_name="Cửa Tùng – Vĩnh Linh",
        text=text,
        source=href or f"{kind}:{slug}",
        href=href,
        maps_url="https://www.google.com/maps/search/?api=1&query=17.07%2C107.11",
        image_url=extra.get("image_url"),
        image_alt=None,
        chunk_index=extra.get("chunk_index", 0),
        score=0.9,
    )


@pytest.fixture()
def assistant(monkeypatch):
    settings = get_settings()
    for key, value in {
        "assistant_enabled": True,
        "assistant_messages_per_day": 30,
        "assistant_global_messages_per_day": 2000,
        "assistant_global_messages_per_month": 30000,
        "assistant_max_tool_iterations": 6,
    }.items():
        monkeypatch.setattr(settings, key, value)

    def install(provider=None, hits=None):
        llm.set_provider_override(provider)
        retriever = FakeRetriever(hits or [hit()])
        retrieval.set_retriever_override(retriever)
        return retriever

    yield install
    llm.set_provider_override(None)
    retrieval.set_retriever_override(None)


def parse_sse(body: str) -> list[tuple[str, dict]]:
    events = []
    for block in body.split("\n\n"):
        if not block.strip():
            continue
        head, data = block.split("\n", 1)
        events.append((head.removeprefix("event: "), json.loads(data.removeprefix("data: "))))
    return events


def chat(client, message, conversation_id=None, locale="vi"):
    response = client.post(
        "/api/assistant/chat", json={"conversationId": conversation_id, "message": message, "locale": locale}
    )
    return response, (parse_sse(response.text) if response.status_code == 200 else [])


def answer_text(events) -> str:
    return "".join(data["delta"] for name, data in events if name == "text")


# --- knowledge --------------------------------------------------------------------------------------------------------


def test_fold_and_paragraph_chunking():
    assert fold("Địa đạo Vịnh Mốc") == "dia dao vinh moc"
    text = "\n\n".join(["Câu một. " * 60, "Đoạn hai ngắn.", "Câu ba. " * 300])
    chunks = split_paragraphs(text)
    assert len(chunks) >= 3
    assert all(len(chunk) <= 1900 for chunk in chunks)
    assert split_paragraphs("") == []


def test_place_restaurant_and_stay_chunks(db):
    area = make_area(db, name_vi="Cửa Tùng – Vĩnh Linh")
    place = Place(area_id=area.id, slug="mui-treo-t", name_vi="Mũi Trèo", address="Vĩnh Linh", latitude=17.1)
    place.images = [PlaceImage(url="/a.jpg", alt="Ảnh", sort_order=0)]
    db.add(place)
    db.flush()
    db.refresh(place)
    [card] = place_chunks(place)
    assert card.text.startswith("Địa danh: Mũi Trèo · Khu vực: Cửa Tùng – Vĩnh Linh · Địa chỉ: Vĩnh Linh")
    assert "Mô tả chi tiết: chưa có thông tin." in card.text
    assert "Giờ mở cửa: chưa có thông tin" in card.text
    assert "cape" in card.text  # English gloss for English queries
    assert card.href == "/places/mui-treo-t" and card.image_url == "/a.jpg"

    restaurant = make_restaurant(db, area, name="Quán Test")
    restaurant.description = f"Nhà hàng ở {area.name_vi}. Thông tin chi tiết đang được cập nhật."
    restaurant.has_price_info = False
    db.flush()
    db.refresh(restaurant)
    chunk = restaurant_chunk(restaurant)
    assert "đang được cập nhật" not in chunk.text
    assert "Giá: chưa có thông tin" in chunk.text and "Thực đơn: chưa có thông tin." in chunk.text
    assert chunk.href == f"/restaurants/{restaurant.slug}"

    stay = Stay(area_id=area.id, slug="coastal-t", name="Coastal Homestay", phones=["0900000000"], services=["lodging"])
    db.add(stay)
    db.flush()
    db.refresh(stay)
    chunk = stay_chunk(stay)
    assert "Homestay" in chunk.text and "0900000000" not in chunk.text
    assert chunk.phone == "0900000000" and chunk.href is None
    assert chunk.maps_url.startswith("https://www.google.com/maps/search/?api=1&query=Coastal%20Homestay")
    assert "phone" in chunk.properties() and "latitude" not in chunk.properties()


# --- engine extensions --------------------------------------------------------------------------------------------


def candidate(**overrides):
    base = {
        "id": "r1",
        "name": "Quán",
        "slug": "quan",
        "areaId": "a",
        "latitude": 17.0,
        "longitude": 107.0,
        "type": "LOCAL_EATERY",
        "priceRange": "BUDGET",
        "minPrice": 0,
        "maxPrice": 0,
        "ratingAverage": 0,
        "ratingCount": 0,
        "averageMealMinutes": 45,
        "isVegetarianFriendly": False,
        "isSpicy": False,
        "tags": [],
        "allergens": [],
        "openingHours": [],
        "hasPriceInfo": False,
    }
    return {**base, **overrides}


def place(pid, lat, lng=107.0):
    return {"id": pid, "slug": pid, "nameVi": pid, "nameEn": None, "areaId": "a", "address": "", "latitude": lat,
            "longitude": lng, "image": None}  # fmt: skip


def trip_input(**overrides):
    base = {
        "start": {"latitude": 17.0, "longitude": 107.0},
        "start_at": datetime.fromisoformat("2026-12-26T07:00:00+07:00"),
        "budget": 20_000_000,
        "number_of_people": 2,
        "transport_mode": "MOTORBIKE",
        "preferences": [],
        "vegetarian": False,
        "allergies": [],
        "desired_stops": 4,
        "max_distance_km": 20,
        "meal_types": ["BREAKFAST", "LUNCH", "SNACK", "DINNER"],
    }
    return RecommendationInput(**{**base, **overrides})


RESTAURANTS = [candidate(id=f"r{i}", slug=f"r{i}", longitude=107.0 + i * 0.001) for i in range(8)]


def test_must_visit_place_is_preferred_even_beyond_the_search_radius():
    near = place("near", 17.001)
    wanted = place("wanted", 17.2)  # ~22 km north: outside max_distance_km, still reachable in a 4 h gap
    plain = generate_recommendation(trip_input(), RESTAURANTS, [near, wanted])
    assert "wanted" not in [stop["place"]["id"] for stop in plain["stops"] if stop["place"]]

    result = generate_recommendation(trip_input(must_visit_place_ids=("wanted",)), RESTAURANTS, [near, wanted])
    visited = [stop["place"]["id"] for stop in result["stops"] if stop["place"]]
    assert visited[0] == "wanted" and "near" in visited


def test_generate_trip_spreads_days_without_repeats_and_flags_unscheduled_places():
    places = [place(f"p{i}", 17.0 + i * 0.002) for i in range(6)]
    trip = generate_trip(trip_input(must_visit_place_ids=("p5", "missing")), 2, RESTAURANTS, places)
    assert [day["date"] for day in trip["days"]] == ["2026-12-26", "2026-12-27"]
    restaurant_ids = [s["restaurant"]["id"] for d in trip["days"] for s in d["stops"] if s["restaurant"]]
    place_ids = [s["place"]["id"] for d in trip["days"] for s in d["stops"] if s["place"]]
    assert len(restaurant_ids) == len(set(restaurant_ids)) == 8
    assert len(place_ids) == len(set(place_ids)) and place_ids[0] == "p5"
    assert trip["warningCodes"][-1] == "MUST_VISIT_NOT_SCHEDULED"
    assert trip["missingMustVisitPlaceIds"] == ["missing"]
    assert trip["summary"]["unknownCostStops"] == 8 and trip["summary"]["totalCost"] == 0
    second_day = trip["days"][1]["stops"][0]["plannedArrivalAt"]
    assert second_day == "2026-12-27T00:00:00.000Z"


# --- providers (mocked clients) -------------------------------------------------------------------------------------


class _Event(dict):
    def to_dict(self):
        return dict(self)


def test_anthropic_provider_request_and_events():
    captured = {}

    def create(**kwargs):
        captured.update(kwargs)
        return iter([_Event(type="message_start", message={"usage": {"input_tokens": 1}}), _Event(type="message_stop")])

    client = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=create)))
    settings = get_settings().model_copy(update={"assistant_model": "claude-opus-5-6", "assistant_effort": "medium"})
    provider = AnthropicProvider(settings, client=client)
    tools = [{"name": "t", "description": "d", "input_schema": {"type": "object"}}]
    events = list(provider.stream(system=[{"type": "text", "text": "s"}], tools=tools, messages=[]))
    assert [event["type"] for event in events] == ["message_start", "message_stop"]
    assert captured["model"] == "claude-opus-5-6"
    assert captured["output_config"] == {"effort": "medium"}
    assert captured["betas"] == ["server-side-fallback-2026-07-01"] and captured["fallbacks"] == "default"
    assert captured["tool_choice"] == {"type": "auto"} and captured["stream"] is True
    assert captured["tools"][0]["eager_input_streaming"] is True and "eager_input_streaming" not in tools[0]
    assert "thinking" not in captured and "temperature" not in captured


def test_anthropic_provider_maps_typed_errors():
    import anthropic
    import httpx2

    request = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")

    def raising(error):
        def create(**_):
            raise error

        return SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=create)))

    cases = [
        (anthropic.RateLimitError("slow down", response=httpx2.Response(429, request=request), body=None), "BUSY"),
        (anthropic.AuthenticationError("bad key", response=httpx2.Response(401, request=request), body=None), "CONFIG"),
        (anthropic.InternalServerError("oops", response=httpx2.Response(500, request=request), body=None), "BUSY"),
        (anthropic.APIConnectionError(request=request), "BUSY"),
    ]
    for error, code in cases:
        provider = AnthropicProvider(get_settings(), client=raising(error))
        with pytest.raises(ProviderError) as info:
            list(provider.stream(system=[], tools=[], messages=[]))
        assert info.value.code == f"PROVIDER_{code}"


def test_sap_aicore_provider_sends_bedrock_body():
    sent = {}

    class Client:
        def invoke_model_with_response_stream(self, body):
            sent["body"] = json.loads(body)
            chunk = {"chunk": {"bytes": json.dumps({"type": "message_stop"}).encode()}}
            return {"body": [chunk]}

    provider = SapAiCoreProvider(get_settings(), client=Client())
    events = list(provider.stream(system=[{"type": "text", "text": "s"}], tools=[], messages=[{"role": "user"}]))
    assert events == [{"type": "message_stop"}]
    assert sent["body"]["anthropic_version"] == "bedrock-2023-05-31" and "model" not in sent["body"]
    assert sent["body"]["tool_choice"] == {"type": "auto"}


# --- chat API ---------------------------------------------------------------------------------------------------------


CITATION = {
    "type": "search_result_location",
    "source": "/places/dia-dao-vinh-moc",
    "title": "Địa Đạo Vịnh Mốc",
    "cited_text": "Địa đạo dài 2.034 m.",
    "search_result_index": 0,
    "start_block_index": 0,
    "end_block_index": 1,
}


def test_chat_answers_with_search_results_citations_and_history(guest_client, assistant, db):
    provider = FakeProvider(
        tool_message("search_catalog", {"query": "dia dao vinh moc"}, preface="Để mình tra cứu."),
        text_message("Địa đạo Vịnh Mốc dài 2.034 m.", citations=[CITATION]),
        text_message("Không có thông tin giờ mở cửa."),
    )
    retriever = assistant(provider, [hit(), hit(chunk_index=1, text="Ba tầng."), hit("stay", "coastal", "Coastal")])
    response, events = chat(guest_client, "Địa đạo Vịnh Mốc có gì?")
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.headers["x-accel-buffering"] == "no" and "no-cache" in response.headers["cache-control"]
    names = [name for name, _ in events]
    assert names[0] == "conversation" and names[-1] == "done"
    assert ("status", {"tool": "search_catalog"}) in events
    assert answer_text(events) == "Để mình tra cứu.\n\nĐịa đạo Vịnh Mốc dài 2.034 m."
    [sources] = [data for name, data in events if name == "sources"]
    assert [item["slug"] for item in sources["items"]] == ["dia-dao-vinh-moc"]  # cited only, deduplicated
    assert sources["items"][0]["href"] == "/places/dia-dao-vinh-moc"

    # The tool result carried citable search_result blocks, two chunks of the same place grouped in one result.
    tool_result = provider.calls[1]["messages"][-1]["content"][0]
    assert tool_result["type"] == "tool_result" and tool_result["tool_use_id"] == "toolu_1"
    blocks = tool_result["content"]
    assert blocks[0]["type"] == "search_result" and blocks[0]["citations"] == {"enabled": True}
    assert len(blocks[0]["content"]) == 2 and blocks[0]["content"][0]["text"].startswith("[kind=place slug=")
    assert retriever.queries[0][0] == "dia dao vinh moc"
    # Cache breakpoints: system prompt and the last message block; the system prompt is byte-stable.
    assert provider.calls[0]["system"][0]["cache_control"] == {"type": "ephemeral"}
    assert provider.calls[1]["messages"][-1]["content"][-1]["cache_control"] == {"type": "ephemeral"}
    assert provider.calls[0]["messages"][0]["content"][0]["text"].startswith("<context>Interface locale: vi")

    conversation_id = events[0][1]["conversationId"]
    view = guest_client.get(f"/api/assistant/conversations/{conversation_id}").json()["data"]
    assert [(m["role"], m["text"]) for m in view["messages"]] == [
        ("user", "Địa đạo Vịnh Mốc có gì?"),
        ("assistant", "Để mình tra cứu.\n\nĐịa đạo Vịnh Mốc dài 2.034 m."),
    ]
    assert view["messages"][1]["sources"][0]["slug"] == "dia-dao-vinh-moc"

    # Second turn replays the stored turn unchanged (append-only), without the cache marker.
    _, events = chat(guest_client, "Mở cửa mấy giờ?", conversation_id)
    replay = provider.calls[2]["messages"]
    assert [message["role"] for message in replay] == ["user", "assistant", "user", "assistant", "user"]
    assert replay[1]["content"][1]["type"] == "tool_use"
    assert replay[3]["content"][0]["citations"][0]["source"] == "/places/dia-dao-vinh-moc"
    assert "cache_control" not in replay[2]["content"][0]
    stored = db.query(AssistantMessage).filter_by(conversation_id=conversation_id).count()
    assert stored == 6


def test_chat_plans_a_trip_and_saves_the_draft(guest_client, assistant, db, login_as):
    area = make_area(db, slug="vinh-linh-t", name_vi="Vĩnh Linh", latitude=17.0, longitude=107.0)
    for i in range(4):
        make_restaurant(db, area, latitude=17.0, longitude=107.0 + i * 0.001, tags=[])
    wanted = Place(area_id=area.id, slug="mui-treo-t", name_vi="Mũi Trèo", latitude=17.01, longitude=107.0)
    db.add(wanted)
    db.flush()
    plan = {
        "area_slug": "vinh-linh-t",
        "start_date": "2026-12-26",
        "number_of_days": 1,
        "number_of_people": 2,
        "must_visit_place_slugs": ["mui-treo-t", "khong-co"],
    }
    provider = FakeProvider(tool_message("plan_trip", plan), text_message("Lịch trình đã sẵn sàng."))
    assistant(provider)
    _, events = chat(guest_client, "Đi 1 ngày ở Vĩnh Linh, 2 người, ghé Mũi Trèo, thứ Bảy")
    [itinerary] = [data for name, data in events if name == "itinerary"]
    assert itinerary["areaName"] == "Vĩnh Linh" and itinerary["numberOfDays"] == 1
    stops = itinerary["days"][0]["stops"]
    assert itinerary["days"][0]["date"] == "2026-12-26"
    assert stops[0]["arrivalAt"] == "2026-12-26T00:00:00.000Z" and stops[0]["mealType"] == "BREAKFAST"
    assert "mui-treo-t" in [stop["slug"] for stop in stops if stop["kind"] == "place"]
    assert stops[0]["cost"] == 2 * 35_000 and stops[0]["isCostKnown"] is True
    assert "UNKNOWN_PLACE" in itinerary["warningCodes"]
    assert itinerary["summary"]["totalCost"] == 4 * 2 * 35_000

    model_view = json.loads(provider.calls[1]["messages"][-1]["content"][0]["content"][0]["text"])
    assert model_view["draftId"] == itinerary["draftId"] and model_view["unknownPlaceSlugs"] == ["khong-co"]
    assert model_view["days"][0]["stops"][0]["time"] == "07:00"

    conversation_id = events[0][1]["conversationId"]
    view = guest_client.get(f"/api/assistant/conversations/{conversation_id}").json()["data"]
    assert view["messages"][1]["itinerary"]["draftId"] == itinerary["draftId"]

    saved = guest_client.post(f"/api/assistant/drafts/{itinerary['draftId']}/save")
    assert saved.status_code == 201
    tour_id = saved.json()["data"]["tourId"]
    assert guest_client.post(f"/api/assistant/drafts/{itinerary['draftId']}/save").json()["data"]["tourId"] == tour_id
    tour = guest_client.get(f"/api/food-tours/{tour_id}").json()["data"]
    assert len(tour["stops"]) == len(stops) and tour["numberOfPeople"] == 2

    other = login_as(make_user(db))
    assert other.post(f"/api/assistant/drafts/{itinerary['draftId']}/save").status_code == 404
    assert other.get(f"/api/assistant/conversations/{conversation_id}").status_code == 404
    assert other.delete(f"/api/assistant/conversations/{conversation_id}").status_code == 404
    assert guest_client.delete(f"/api/assistant/conversations/{conversation_id}").json()["data"] == {"deleted": True}
    assert guest_client.get(f"/api/assistant/conversations/{conversation_id}").status_code == 404


def test_invalid_tool_input_is_returned_as_an_error_result(guest_client, assistant):
    provider = FakeProvider(
        tool_message("plan_trip", {"area_slug": "x", "number_of_days": 9}, tool_id="a"),
        tool_message("search_catalog", '{"query": "bi', tool_id="b"),
        text_message("Bạn đi mấy ngày?"),
    )
    assistant(provider)
    _, events = chat(guest_client, "Lên lịch giúp mình")
    first = provider.calls[1]["messages"][-1]["content"][0]
    assert first["is_error"] is True and "Invalid input" in first["content"][0]["text"]
    second = provider.calls[2]["messages"][-1]["content"][0]
    assert second["is_error"] is True and "INVALID_JSON" in second["content"][0]["text"]
    assert events[-1][0] == "done"


def test_refusal_and_provider_errors(guest_client, assistant):
    assistant(FakeProvider(text_message("", stop="refusal")))
    _, events = chat(guest_client, "...", locale="en")
    assert "Sorry, I can't help with that request" in answer_text(events)
    assert events[-1][0] == "done"

    assistant(FakeProvider(error=ProviderError("PROVIDER_BUSY", "secret details")))
    _, events = chat(guest_client, "Xin chào")
    assert events[-1][0] == "error" and events[-1][1]["code"] == "PROVIDER_ERROR"
    assert "secret" not in events[-1][1]["message"]


def test_tool_loop_is_bounded(guest_client, assistant, monkeypatch):
    monkeypatch.setattr(get_settings(), "assistant_max_tool_iterations", 2)
    provider = FakeProvider(tool_message("list_areas", {}), repeat_last=True)
    assistant(provider)
    _, events = chat(guest_client, "Có những khu nào?")
    assert len(provider.calls) == 4  # 2 tool rounds + 1 limit round + 1 final call
    limited = provider.calls[3]["messages"][-1]["content"][0]
    assert limited["is_error"] is True and "limit" in limited["content"][0]["text"]
    assert events[-1][0] == "done"


def test_request_validation_kill_switch_and_rate_limits(guest_client, assistant, monkeypatch):
    assistant(FakeProvider(text_message("Chào bạn"), text_message("Chào lại")))
    assert guest_client.get("/api/assistant/status").json()["data"] == {"enabled": True, "remainingToday": 30}

    for body in ({"message": ""}, {"message": "x" * 1001}, {"message": "hi", "locale": "fr"}, [1]):
        response = guest_client.post("/api/assistant/chat", json=body)
        assert response.status_code == 400 and response.json()["error"]["code"] == "BAD_REQUEST"
    missing = guest_client.post("/api/assistant/chat", json={"conversationId": "nope", "message": "hi"})
    assert missing.status_code == 404

    monkeypatch.setattr(get_settings(), "assistant_messages_per_day", 1)
    assert chat(guest_client, "Chào")[0].status_code == 200
    limited, _ = chat(guest_client, "Chào nữa")
    assert limited.status_code == 429 and limited.json()["error"]["code"] == "RATE_LIMITED"
    assert guest_client.get("/api/assistant/status").json()["data"]["remainingToday"] == 0

    monkeypatch.setattr(get_settings(), "assistant_enabled", False)
    disabled, _ = chat(guest_client, "Chào")
    assert disabled.status_code == 503 and disabled.json()["error"]["code"] == "ASSISTANT_DISABLED"
    assert guest_client.get("/api/assistant/status").json()["data"]["enabled"] is False


def test_global_daily_cap(guest_client, assistant, monkeypatch, db):
    assistant(FakeProvider(text_message("ok")))
    monkeypatch.setattr(get_settings(), "assistant_global_messages_per_day", 3)
    service.record_usage(db, "someone-else", messages=3)
    response, _ = chat(guest_client, "Chào")
    assert response.status_code == 429 and response.json()["error"]["code"] == "RATE_LIMITED"


def test_purge_expired_conversations(db):
    user = make_user(db)
    old = AssistantConversation(user_id=user.id, provider="fake", model="m", updated_at=datetime(2020, 1, 1))
    fresh = AssistantConversation(user_id=user.id, provider="fake", model="m")
    db.add_all([old, fresh])
    db.flush()
    old.updated_at = datetime.now() - timedelta(days=31)
    db.commit()
    assert service.purge_expired(db, 30) >= 1
    assert db.get(AssistantConversation, fresh.id) is not None
    assert db.get(AssistantConversation, old.id) is None
    assert db.get(User, user.id) is not None
