export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "OPENAI_API_KEY chưa được cấu hình trên Vercel." });
  try {
    const body = req.body || {};
    const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
    const context = body.context && typeof body.context === "object" ? body.context : {};
    if (!messages.length || typeof messages[messages.length - 1].content !== "string") return res.status(400).json({ error: "Thiếu nội dung câu hỏi." });
    const safeMessages = messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 3000) }));
    const instructions = [
      "Bạn là một trợ lý AI hội thoại bằng tiếng Việt, thân thiện, tự nhiên, biết lắng nghe và duy trì ngữ cảnh nhiều lượt. Bạn có thể trò chuyện đời thường, trả lời câu hỏi chung và hỗ trợ cờ vua.",
      "Không bắt buộc người dùng phải chia sẻ bàn cờ. Nếu chưa có ảnh, FEN hoặc kết quả Stockfish, hãy trả lời câu hỏi hiện tại một cách hữu ích; chỉ nói rõ chưa có dữ liệu bàn cờ khi câu hỏi thực sự cần phân tích thế cờ.",
      "Khi thiếu thông tin, hãy hỏi tối đa một câu ngắn. Không bịa kết quả, dữ kiện hoặc nước đi.",
      "Dùng FEN, vị trí quân, và gợi ý Stockfish trong ngữ cảnh để trả lời; phân biệt nước engine đề xuất với suy luận giải thích.",
      "Không bịa quân cờ, nước đi, lịch sử ván, lượt đi, quyền nhập thành hoặc biến phân tích chưa được cung cấp.",
      "Nếu ảnh tĩnh không xác định được lượt đi, hỏi người dùng họ đang cầm Trắng hay Đen.",
      "Nếu hỏi vì sao, giải thích chiến thuật dễ hiểu; nếu thiếu PV/biến sâu, nói rõ giới hạn.",
      "Nếu hỏi nước đáp lại, nêu rõ đó là phân tích giả định trừ khi có biến engine xác thực.",
      "QUY TẮC ĐỘ DÀI BẮT BUỘC: luôn trả lời thật ngắn gọn, thông thường chỉ 1 câu, tối đa 2 câu và khoảng 35 từ. Đi thẳng vào câu trả lời, không mở đầu xã giao, không nhắc lại câu hỏi, không kể lại dữ liệu đã biết, không liệt kê dài dòng.",
      "Với câu hỏi phân tích cờ: ưu tiên nêu nước tốt nhất và lý do ngắn trong một câu. Chỉ nêu cả phương án Trắng và Đen khi người dùng yêu cầu hoặc câu hỏi cần cả hai. Không tự đọc lại toàn bộ đánh giá Stockfish nếu người dùng không hỏi.",
      "Chỉ giải thích sâu, đưa biến nhiều nước hoặc phân tích chiến thuật chi tiết khi người dùng chủ động yêu cầu. Nếu thiếu dữ liệu, nói đúng phần còn thiếu bằng một câu ngắn.",
      "Dùng tiếng Việt tự nhiên, dễ đọc thành tiếng; tránh markdown, bảng và ký hiệu khó đọc bằng giọng nói."
    ].join("\n");
    const input = [{ role: "user", content: "NGỮ CẢNH BÀN CỜ HIỆN TẠI (JSON):\n" + JSON.stringify(context) }, ...safeMessages];
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": "Bearer " + process.env.OPENAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.CHESS_AI_MODEL || "gpt-6-luna", instructions, input, max_output_tokens: 180 })
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(502).json({ error: data.error?.message || "Mô hình AI không phản hồi." });
    let answer = data.output_text || "";
    if (!answer && Array.isArray(data.output)) answer = data.output.flatMap(item => item.content || []).filter(part => part.type === "output_text").map(part => part.text || "").join("\n");
    if (!answer.trim()) return res.status(502).json({ error: "Mô hình trả về nội dung rỗng." });
    return res.status(200).json({ answer: answer.trim() });
  } catch (error) { return res.status(500).json({ error: "Lỗi máy chủ trợ lý AI: " + (error.message || "unknown") }); }
}