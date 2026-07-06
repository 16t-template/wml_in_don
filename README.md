# Wameli Quick Filter

Extension Chrome them thanh loc nhanh vao trang `https://phanmem.wameli.vn/admin/` cho module:

- Don hang
- Xuat kho / Xuat kho don hang

## Cach cai dat

1. Mo Chrome va vao `chrome://extensions/`.
2. Bat `Developer mode`.
3. Chon `Load unpacked`.
4. Chon thu muc nay: `D:\tải xuống 2\exten wameli`.

## Cach dung

Vao module Don hang hoac Xuat kho don hang, extension se chen thanh `Loc nhanh` ngay ben duoi khu vuc tim kiem.

- `Hom nay`, `Hom qua`, `7 ngay`, `Thang nay`: tu dong dien tu ngay/den ngay va bam `Tim kiem`.
- Cac nut `8H` den `17H`: chon nhanh truong gio neu module co dropdown gio.
- `Kho`, `San`: tu dong lay option tu dropdown co san tren trang va bam `Tim kiem` sau khi chon.
- Dropdown `Trang thai` tren form goc duoc doi thanh nut nhanh tai cho, khong lap lai trong khung loc nhanh ben duoi.
- O noi dung ben duoi tu tao text dang `FILE 16H 16/05/2026 CNMB`, co nut `Copy text` va `Chup anh`. Nut `Chup anh` dung Chrome debugger de chup toan trang roi mo cua so nho cua extension de copy anh vao bang tam.
- `Luu chuong trinh`: luu toan bo bo loc hien tai, gom ngay, gio, kho, san, trang thai. Chuong trinh da luu se hien thanh nut rieng de bam goi lai va loc nhanh.
- Neu ngay dang la `Hom nay`, `Hom qua`, `7 ngay`, hoac `Thang nay`, chuong trinh se luu theo ngay dong. Sang ngay moi bam lai thi ngay tu dong doi theo ngay hien tai.
- Chuong trinh da luu co the `Sua` ten, `Ghim` len dau, keo tha de sap xep lai thu tu, hoac bam `x` de xoa.
- `Xuat JSON` de tai danh sach chuong trinh loc ve may, `Nhap JSON` de dua sang trinh duyet hoac may khac.
- Trang `Lich su in` se tu them nut `Tai PDF` canh link `Xem file`, va nut `Tai tat ca PDF` de tai lan luot tat ca file dang hien tren bang.
- Trang `Don hang > Them moi` se doi cac truong `San`, `Kho`, `Ngay`, `Gio` thanh nut bam nhanh va co `Luu chuong trinh` rieng cho man them moi. Truong `Shop` giu dropdown goc nhung van duoc luu trong chuong trinh.
- Nut `An/Hien` o goc phai dung de thu gon hoac mo lai khung loc nhanh.
- `Xoa loc`: xoa input/select trong khu vuc loc va tim lai.

Extension chi chay tren domain Wameli admin da khai bao trong `manifest.json`.
