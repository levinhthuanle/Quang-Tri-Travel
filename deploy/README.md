# Deploy lên VPS (nginx + HTTPS)

`docker-compose.prod.yml` chồng lên `docker-compose.yml`: thêm **nginx** (cổng 80/443) và **certbot** (Let's Encrypt),
đồng thời đóng mọi cổng khác (Postgres, Weaviate, backend, frontend chỉ nằm trong mạng nội bộ của compose).

```
Internet ─► nginx :80/:443 ─┬─ /api/assistant/chat ─► frontend:3000   (SSE, tắt buffering)
                            ├─ /api/*              ─► backend:8000
                            └─ còn lại             ─► frontend:3000
```

Yêu cầu: Ubuntu 22.04/24.04, Docker Engine + Compose >= 2.24, VPS >= 2 vCPU / 4 GB RAM.

## Lần đầu

1. **DNS**: trỏ bản ghi A của tên miền về IP VPS. Mở firewall cổng 22, 80, 443 (không mở cổng nào khác).
2. **Mã nguồn + dữ liệu** (`data_clean/` bị gitignore, 236 MB, phải copy riêng):
   ```sh
   git clone <repo> && cd FTU_FoodTourApp
   rsync -avz ./data_clean/ user@vps:~/FTU_FoodTourApp/data_clean/     # chạy từ máy local
   ```
3. **Cấu hình**:
   ```sh
   cp .env.prod.example .env      # điền DOMAIN, LETSENCRYPT_EMAIL, NEXT_PUBLIC_APP_URL
   openssl rand -hex 32           # chạy 2 lần: AUTH_SECRET và POSTGRES_PASSWORD
   cp backend/.env.example backend/.env   # đặt ASSISTANT_PROVIDER=anthropic, ANTHROPIC_API_KEY=...
   ```
   `WEAVIATE_URL`, `DATABASE_URL`, `AUTH_SECRET`... trong `backend/.env` bị compose ghi đè nên không cần sửa.
4. **Khởi động + xin chứng chỉ HTTPS** (một lệnh):
   ```sh
   sh deploy/init-letsencrypt.sh
   ```
   Script build và chạy stack ở chế độ HTTP, xin chứng chỉ qua HTTP-01, rồi tạo lại nginx ở chế độ HTTPS.
   Build Next.js cần ~2 GB RAM: nếu VPS chỉ có 2 GB thì thêm swap trước (`fallocate -l 2G /swapfile` ...).
5. **Nạp dữ liệu** (một lần):
   ```sh
   alias dc='docker compose -f docker-compose.yml -f docker-compose.prod.yml'
   dc --profile seed run --rm catalog                      # import danh mục thật từ data_clean
   dc exec backend python -m app.cli index-knowledge       # dựng vector index cho trợ lý (lần đầu tải model e5)
   ```

## Vận hành

```sh
alias dc='docker compose -f docker-compose.yml -f docker-compose.prod.yml'
dc ps                         # trạng thái
dc logs -f nginx backend      # log
git pull && dc up -d --build  # cập nhật phiên bản mới
dc exec postgres pg_dump -U postgres foodtour | gzip > backup-$(date +%F).sql.gz
```

- Chứng chỉ tự gia hạn (container `certbot` kiểm tra mỗi 12 giờ, nginx tự reload mỗi 6 giờ).
- Chỉ thử bằng IP, chưa có tên miền: để `DOMAIN` trống và bỏ qua bước xin chứng chỉ, site chạy HTTP tại `http://<IP>`.
- Đổi `NEXT_PUBLIC_APP_URL` phải build lại frontend (`dc up -d --build frontend`).
- Cần sao lưu: `pg_dump` ở trên, volume `uploads` (ảnh admin upload) và `weaviate-data` (dựng lại được bằng `index-knowledge`).
