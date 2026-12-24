"""Pure helpers of the Overture importer (no network, no database)."""

from app.models import RestaurantType
from app.seed.overture_import import keep, local_phone, restaurant_type

BASE = {"confidence": 0.9, "status": "open", "country": "VN", "address": "", "lat": 16.81, "lon": 107.1}


def test_maps_overture_categories_to_restaurant_types():
    assert restaurant_type("coffee_shop", "coffee_shop") is RestaurantType.CAFE
    assert restaurant_type("non_alcoholic_beverage_venue", "bubble_tea_shop") is RestaurantType.CAFE
    assert restaurant_type("casual_eatery", "bakery") is RestaurantType.DESSERT_SHOP
    assert restaurant_type("restaurant", "seafood_restaurant") is RestaurantType.RESTAURANT
    assert restaurant_type("cafe", "internet_cafe") is None


def test_normalises_vietnamese_phone_numbers():
    assert local_phone(["+84 905 123 456"]) == "0905123456"
    assert local_phone(["0233 3852 999"]) == "02333852999"
    assert local_phone(["abc"]) is None


def test_keeps_food_places_in_old_quang_tri_only():
    assert keep({**BASE, "name": "Cà phê Nhẫn Cỏ"}, 0.7)
    assert keep({**BASE, "name": "Nhà Hàng- Karaoke Quỳnh Anh"}, 0.7)
    assert not keep({**BASE, "name": "Karaoke Tuấn Hưng"}, 0.7)
    assert not keep({**BASE, "name": "Cửa hàng Đăng Hồng Quân"}, 0.7)  # "ăn" inside "Đăng" is not a food word
    assert not keep({**BASE, "name": "Quán A", "confidence": 0.5}, 0.7)
    assert not keep({**BASE, "name": "Quán B", "address": "Lệ Thủy, Quảng Bình"}, 0.7)
    assert not keep({**BASE, "name": "Quán C", "lat": 16.55, "lon": 107.38}, 0.7)  # Phong Điền, Huế
