# Chess AI Web

Ứng dụng web/PWA nhận diện bàn cờ từ ảnh hoặc khung hình chia sẻ màn hình, sau đó dùng Stockfish tìm nước đi tốt nhất cho từng bên. Ứng dụng không có bàn cờ chỉnh sửa hoặc nhập quân thủ công.

## Luồng sử dụng

1. Tải lên ảnh chụp màn hình bàn cờ rõ, đủ bốn cạnh.
2. Mô hình FENShot/ONNX đọc lưới 8×8, phân loại quân Trắng/Đen và trả về vị trí FEN cùng độ tin cậy.
3. Ứng dụng kiểm tra kết quả; vị trí có độ tin cậy thấp sẽ bị từ chối thay vì tự đoán.
4. Stockfish phân tích cùng vị trí hai lần: giả định Trắng đi và giả định Đen đi. Hai kết quả hiển thị trong cùng vùng phân tích.
5. Khi chia sẻ màn hình, trình duyệt chụp khung hình định kỳ và đưa qua cùng pipeline nhận diện ảnh. Khi vị trí mới được nhận diện đáng tin cậy, ứng dụng phân tích lại.
6. Có thể bật đọc kết quả và thông báo hệ thống nếu trình duyệt cấp quyền.

## Mô hình nhận diện và huấn luyện

Ứng dụng tích hợp mô hình CNN FENShot đã được huấn luyện trước để phân loại các ô cờ, chạy trong trình duyệt qua ONNX Runtime Web. Đây không phải mô hình tự huấn luyện riêng từ đầu trong repository này. Dự án FENShot công khai mô tả quy trình huấn luyện từ dữ liệu tổng hợp gồm nhiều bộ quân cờ, giao diện bàn cờ và biến thể ảnh; mã huấn luyện gốc nằm trong repository của FENShot.

Bảng mô phỏng/kiểm định trong ứng dụng:
- Kiểm tra đủ 64 tọa độ từ a8 đến h1.
- Bao phủ đủ 12 ký hiệu quân cờ Trắng/Đen.
- Kiểm tra các thế mẫu: khai cuộc, trung cuộc, tàn cuộc, phong cấp và nhập thành.
- Xác thực FEN và nước đi hợp lệ bằng chess.js.
- Kiểm tra mô hình nhận diện có thể khởi tạo và Stockfish hoàn tất bắt tay UCI.

Các kiểm tra mô phỏng này xác thực đường ống xử lý và luật cờ; chúng không thay thế đánh giá độ chính xác thị giác trên một tập ảnh bàn cờ thật đã gán nhãn.

## Giới hạn kỹ thuật

- Mô hình FENShot nhắm tới ảnh bàn cờ 2D/screenshot. Không đảm bảo đọc đúng bàn cờ vật lý chụp nghiêng, quân 3D, ảnh bị che hoặc giao diện quá nhỏ.
- Ảnh tĩnh không thể xác định đầy đủ lịch sử ván. Quyền nhập thành được suy ra từ vị trí vua/xe; trạng thái bắt tốt qua đường và lịch sử nước đi có thể không đầy đủ.
- Hai phân tích Trắng/Đen là hai lượt giả định độc lập trên cùng một vị trí, không phải khôi phục chính xác bên tới lượt thực tế.
- Chia sẻ màn hình web phụ thuộc hỗ trợ của trình duyệt và quyền người dùng. iOS có thể tạm ngưng JavaScript khi Safari xuống nền hoặc thiết bị khóa; không thể cam kết quét và đọc liên tục ở nền.
- Kiểm tra cú pháp và mô phỏng trong ứng dụng không thay thế thử nghiệm thực tế trên iPhone và các ứng dụng cờ cụ thể.

## Công nghệ

- FENShot + ONNX Runtime Web: nhận diện bàn cờ và quân cờ.
- chess.js: kiểm tra FEN và luật đi quân.
- Stockfish Web Worker: tìm nước đi.
- SpeechSynthesis + Notifications: đọc và thông báo kết quả. Trợ lý giọng nói chuyển nước đi UCI thành lời tiếng Việt (tên quân, ô đi, ô đến), đọc phương án riêng cho Trắng/Đen, cho phép chọn giọng tiếng Việt có sẵn trên thiết bị và điều chỉnh tốc độ. Đây là tổng hợp tiếng nói (TTS) của trình duyệt/thiết bị, không phải mô hình giọng nói riêng đã được huấn luyện từ đầu; chất lượng và danh sách giọng phụ thuộc iOS/trình duyệt.
- Service Worker: cache giao diện PWA.

## Chạy và triển khai

Mở bằng HTTPS hoặc triển khai repository như static site trên Vercel. Không cần backend hay secret. Các mô hình và engine được tải từ CDN khi sử dụng.

## Trò chuyện bằng giọng nói (bản hội thoại đầu tiên)

- Có chế độ hội thoại liên tục: khi bật trợ lý, micro nhận câu nói tiếng Việt qua Web Speech Recognition; sau mỗi câu, AI trả lời thành tiếng rồi tự tiếp tục lắng nghe khi trình duyệt cho phép. Người dùng cũng có thể nhập câu hỏi.
- Câu hỏi và câu trả lời được giữ trong lịch sử hội thoại ngắn và gửi kèm ngữ cảnh gần nhất để mô hình hiểu các câu hỏi tiếp nối như “vì sao?”, “nói rõ hơn” hoặc “còn phương án khác?”.
- Nếu chưa có bàn cờ hoặc kết quả phân tích, mô hình vẫn có thể trò chuyện và trả lời câu hỏi thông thường; không bắt buộc phải có dữ liệu Stockfish.
- Trợ lý trả lời dựa trên kết quả Stockfish gần nhất, hỗ trợ hỏi nước đi cho Trắng/Đen, hỏi lý do và yêu cầu phương án khác; nó nêu rõ khi dữ liệu hiện tại chưa đủ để giải thích biến sâu.
- Câu trả lời được đọc bằng giọng TTS trên thiết bị. Trong lúc AI nói, nhận dạng giọng nói tạm dừng để tránh micro nghe lại chính giọng AI; sau khi nói xong, trợ lý tự bật nghe lại.
- Đây là lớp hội thoại theo ngữ cảnh cục bộ, chưa phải mô hình ngôn ngữ được fine-tune/huấn luyện riêng. Nhận dạng giọng nói phụ thuộc API và quyền micro của trình duyệt; iOS có thể hạn chế hoạt động khi ứng dụng xuống nền. Không thể đảm bảo nghe liên tục khi rời Safari hoặc khóa thiết bị.


## Trợ lý hội thoại AI (Responses API)

Ứng dụng có nút nổi **Kích hoạt trợ lý AI**. Khi bật, giao diện mở tới khu vực hội thoại, cố gắng bật nhận dạng giọng nói tiếng Việt và tiếp tục quét màn hình nếu người dùng đã cấp quyền chia sẻ. Người dùng vẫn phải chủ động bấm **Chia sẻ màn hình** để cấp quyền cho trình duyệt.

Phần hội thoại gọi API serverless `/api/assistant` trên Vercel. API gửi câu hỏi, tối đa 12 lượt hội thoại gần nhất, FEN/vị trí quân và kết quả Stockfish tới OpenAI Responses API. Khóa API chỉ được đọc ở máy chủ, không đưa vào JavaScript trình duyệt.

### Cấu hình bắt buộc trên Vercel

Thêm Environment Variables cho đúng project và môi trường Production/Preview:
- `OPENAI_API_KEY`: API key của dự án OpenAI Platform (không phải mật khẩu ChatGPT).
- `CHESS_AI_MODEL` (không bắt buộc): mặc định `gpt-6-luna`.

Sau khi thêm biến môi trường, triển khai lại deployment. Nếu thiếu khóa, API trả về 503 và ứng dụng thông báo đang dùng câu trả lời dự phòng dựa trên Stockfish.

Đây là tích hợp một mô hình ngôn ngữ có sẵn qua API, được định hướng bằng system instructions và ngữ cảnh cờ vua; **không phải fine-tuning/training trọng số mô hình riêng**. Muốn fine-tune thực sự cần bộ dữ liệu hội thoại/đánh giá được tuyển chọn và quy trình huấn luyện riêng. API chưa được kiểm thử đầu-cuối trong deployment thật cho đến khi cấu hình khóa và triển khai thành công.

Giới hạn: nhận dạng giọng nói và TTS phụ thuộc hỗ trợ của trình duyệt/thiết bị. iOS có thể tạm dừng micro, JavaScript và quét màn hình khi Safari xuống nền hoặc thiết bị khóa.
