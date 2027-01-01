# Chess AI Web

Trợ lý cờ vua chạy trên trình duyệt, nhận diện bàn cờ từ ảnh và khung hình chia sẻ màn hình, sau đó dùng Stockfish phân tích.

## Luồng sử dụng

1. Tải lên ảnh chụp bàn cờ. AI nhận diện hướng bàn, 64 ô và quân cờ bằng FENShot/ONNX Runtime Web.
2. Ứng dụng lưu vị trí nhận diện làm ảnh tham chiếu và hiển thị danh sách quân cờ theo tọa độ ô.
3. Chia sẻ màn hình của ứng dụng cờ. Mỗi 2,5 giây, trình duyệt chụp một khung hình và chuyển qua đúng pipeline nhận diện ảnh đã dùng ở bước 1.
4. Khi nhận diện được vị trí mới với độ tin cậy đủ cao, Stockfish phân tích độc lập phương án tốt nhất cho Trắng và Đen; kết quả hiển thị trong cùng khu vực và có thể đọc bằng giọng nói.
5. Nếu vị trí không đổi hoặc độ tin cậy thấp, ứng dụng không tự tạo gợi ý mới để tránh phân tích nhầm.

## Công nghệ

- FENShot + ONNX Runtime Web: nhận diện lưới bàn cờ và phân loại quân cờ từ ảnh bàn cờ 2D.
- Stockfish Web Worker: phân tích hai lượt giả định (Trắng đi và Đen đi) từ cùng vị trí được nhận diện.
- SpeechSynthesis: đọc kết quả bằng tiếng Việt khi trình duyệt cho phép.
- PWA service worker: cache giao diện web.

## Giới hạn cần biết

- Mô hình nhận diện hiện tại hướng tới bàn cờ số 2D, bàn cờ phẳng và ảnh chụp màn hình rõ nét. Không đảm bảo nhận diện bàn cờ vật lý chụp nghiêng hoặc quân cờ 3D/phối cảnh.
- Phân tích riêng Trắng và Đen nghĩa là Stockfish được chạy hai lần trên cùng vị trí, lần lượt đặt bên tới lượt là Trắng rồi Đen. Ảnh tĩnh không cung cấp quyền nhập thành, lịch sử bắt tốt qua đường hoặc đầy đủ lịch sử ván; do đó metadata FEN được khởi tạo với quyền nhập thành/bắt tốt qua đường rỗng. Các thế cờ cần metadata lịch sử chính xác có thể cho kết quả khác.
- Chỉ dùng khung hình có nhận diện đáng tin cậy. Nếu giao diện cờ bị che, hiệu ứng chuyển động, bàn cờ đổi hướng hoặc nhiều nước đi diễn ra giữa các lần chụp, kết quả nhận diện có thể không ổn định.
- Chia sẻ màn hình trên web chỉ hoạt động khi trình duyệt hỗ trợ Screen Capture API và người dùng cấp quyền. Trên iOS, Safari có thể tạm ngưng JavaScript khi chạy nền hoặc khóa máy; không thể đảm bảo quét liên tục khi rời trang.
- Giọng đọc cũng có thể bị iOS hạn chế khi trang ở nền hoặc thiết bị khóa.
- Việc kiểm tra cú pháp mã không thay thế cho kiểm thử thực tế trên iPhone và ứng dụng cờ cụ thể.

## Chạy và triển khai

Mở index.html trên trình duyệt hiện đại hoặc triển khai repository như static site. Không cần backend hoặc secret.
