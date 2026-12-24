# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Primary: Vietnamese travellers (domestic tourism first) planning or dreaming about a trip to Quảng Trị province,
  including the former Quảng Bình (merged). Mostly on phones; many arrive with no account and no intent to sign up.
- Secondary: English-speaking international visitors (English is optional, Vietnamese is the default).
- Internal: the owner's operations team (Admin, Moderator) and, later, local partners (homestays, eateries).

## Product Purpose

**Về Quảng Trị** — *"Đi để nhớ, về để thương"* (EN: "Travel to remember, return to cherish") — helps people discover
Quảng Trị's places, history, food and stays, then save favorites, review places and plan trips. Success: a first-time
visitor becomes curious enough to explore destinations and build or save a trip.

## Positioning

A single-province platform with a point of view: Quảng Trị told as one place with one story (the coast, the Trường Sơn
mountains, Phong Nha caves, the Bến Hải / Hiền Lương line, the Ancient Citadel, Vịnh Mốc), rather than a generic
nationwide listings site.

## Operating Context

- No sign-in needed: every visitor gets a guest session and can use every feature; an account keeps the data across
  devices (spec 008).
- Frontend Next.js 16 + next-intl (vi default, en optional); backend FastAPI; data on the home page comes from one
  `GET /api/home` call.
- 8 tourism areas: Phong Nha – Kẻ Bàng, Đồng Hới – Nhật Lệ, Vũng Chùa – Đảo Yến, Đông Hà – Thành cổ,
  Cửa Tùng – Vĩnh Linh, Cửa Việt – Gio Linh, Khe Sanh – Đakrông, Đảo Cồn Cỏ.

## Capabilities and Constraints

- Live: area catalog, place/restaurant catalog with filters, map (Leaflet/OSM), favorites, reviews, rule-based trip
  generator, saved trips, profile, admin/moderation, background music (off by default).
- Planned, not built: stays (003), sample itineraries (004), booking requests (005), partner portal (006),
  AI trip assistant (007), Google/Zalo login. Do not present these as available.
- Do not crawl Google Maps, Foody, Agoda or similar. Demo content is flagged `isDemo` and hidden in production.
- Homepage redesign scope (2026-12-14): the homepage only; other pages keep the current app shell for now.

## Brand Commitments

- Name **Về Quảng Trị**, slogan **"Đi để nhớ, về để thương"**. Logo: `frontend/public/images/brand/logo.svg`.
- Voice: warm, respectful, local; Vietnamese first. History (war-era sites) is told with respect and restraint.

## Evidence on Hand

- Area cover photos: `frontend/public/images/areas/*/cover.jpg` (Wikimedia Commons, credits in `CREDITS.md`; temporary
  until the owner supplies photos).
- Approved: temporary additional Wikimedia Commons photos (CC/CC0, credited) of Quảng Trị landmarks, people and food.
- Restaurants are **fictional demo** businesses with real local dishes; demo food photos are not shot in Quảng Trị.
- Editorial history/culture copy: drafted by the design work from well-established facts, pending owner review.
- No testimonials, visitor numbers, awards, press or partner logos exist. Do not invent them.

## Product Principles

1. Open by default: nothing asks a visitor to sign in to look, save or plan.
2. Truthful content: real places, honest labels for demo data, no invented claims.
3. Vietnamese first, bilingual always.
4. The homepage is the product's first impression and the owner's top priority.

## Accessibility & Inclusion

Lighthouse accessibility 100 on the home page is the current bar; respect `prefers-reduced-motion`; works on 360 px phones.
