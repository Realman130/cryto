# LINK Portfolio Dashboard (Guest mode + Vercel)

Dashboard quản lý danh mục đầu tư (tập trung cho **LINK**) có:

- Bảng: Coin, giá mua, giá hiện tại, số lượng, vốn ban đầu, giá trị hiện tại, lời/lỗ
- Có ô **tỷ giá USDT/VND** (lấy từ CoinGecko), dùng để quy đổi `$ * USDT(VND)` ra giá trị VND
- Tự cập nhật giá **mỗi 5 phút** (client polling)
- **Guest mode**: dữ liệu danh mục lưu trong **localStorage của trình duyệt** (không cần đăng nhập)

## 1) Yêu cầu

- Node.js 18+ (khuyến nghị 20+)
- Tài khoản GitHub (để đẩy code)
- Tài khoản Vercel (để deploy)

## 2) Chạy local bằng VS Code

1. Mở folder project trong VS Code.
2. Cài package và chạy:

```bash
npm install
npm run dev
```

Mở `http://localhost:3000` → thêm vị thế LINK.

## 3) Deploy lên Vercel (có domain live)

1. Push repo lên GitHub.
2. Vercel → **New Project** → import repo.
3. Deploy → bạn sẽ có domain dạng `*.vercel.app`.
4. Nếu muốn custom domain: Vercel → **Settings → Domains**.

## 4) Giá realtime / 5 phút

- UI gọi API nội bộ: `GET /api/market`
- API này lấy giá từ CoinGecko (LINK/USD và USDT/VND) và UI refresh theo interval 5 phút.

Muốn đổi chu kỳ cập nhật: sửa interval trong `src/app/page.tsx` (đoạn `setInterval(..., 5 * 60 * 1000)`).

## Ghi chú

- Dữ liệu danh mục nằm trong **localStorage** (theo từng trình duyệt + từng domain). Nếu bạn xoá dữ liệu trình duyệt / đổi máy / đổi browser thì sẽ mất.
- App có nút **Xuất JSON / Nhập JSON** để backup và chuyển dữ liệu khi đổi domain/trình duyệt.
- Đây là template cá nhân; bạn có thể mở rộng thêm nhiều coin bằng cách mở rộng API `src/app/api/market/route.ts` + logic tính trong `src/app/page.tsx`.
