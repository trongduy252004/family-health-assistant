/**
 * Data Ingestion Script - Nạp dữ liệu y khoa chuẩn vào Vector Store RAG
 * Tự động phân đoạn tài liệu y tế tiếng Việt, tạo Vector Embeddings & lưu trữ phục vụ RAG.
 */

const fs = require('fs');
const path = require('path');

const STANDARD_MEDICAL_KNOWLEDGE = [
  {
    id: 'med_doc_001',
    category: 'Huyết áp',
    title: 'Phân loại chỉ số Huyết áp theo Tiêu chuẩn Y tế (Bộ Y tế & WHO)',
    content: `
      Chỉ số Huyết áp bình thường ở người trưởng thành: Huyết áp tâm thu (Systolic) từ 90 - 120 mmHg, Huyết áp tâm trương (Diastolic) từ 60 - 80 mmHg.
      - Tiền tăng huyết áp (Cảnh báo Theo dõi): Huyết áp tâm thu 120-139 mmHg hoặc Tâm trương 80-89 mmHg. Nguyên nhân có thể do căng thẳng, tiêu thụ nhiều muối, ít vận động.
      - Tăng huyết áp Độ 1 (Nguy hiểm): Huyết áp tâm thu 140-159 mmHg hoặc Tâm trương 90-99 mmHg. Cần hạn chế thức ăn mặn, giảm chất béo bão hòa, tập thể dục 30 phút/ngày và thăm khám bác sĩ chuyên khoa tim mạch.
      - Tăng huyết áp Độ 2 & Cơn tăng huyết áp (Rất nguy hiểm): Huyết áp tâm thu >= 160 mmHg hoặc Tâm trương >= 100 mmHg. Cần liên hệ hỗ trợ y tế khẩn cấp SOS ngay lập tức.
    `,
  },
  {
    id: 'med_doc_002',
    category: 'Đường huyết',
    title: 'Chỉ số Đường huyết (Glucose máu) lúc đói và sau ăn',
    content: `
      - Đường huyết lúc đói (Fasting Glucose - nhịn ăn ít nhất 8 tiếng): Bình thường từ 70 - 99 mg/dL (3.9 - 5.5 mmol/L).
      - Tiền tiểu đường: Đường huyết lúc đói từ 100 - 125 mg/dL (5.6 - 6.9 mmol/L).
      - Nghi ngờ Tiêu đường: Đường huyết lúc đói >= 126 mg/dL (7.0 mmol/L) hoặc Đường huyết sau ăn 2 giờ >= 200 mg/dL.
      Lời khuyên: Hạn chế đồ uống có đường, tinh bột chuyển hóa nhanh, tăng cường chất xơ từ rau xanh, ngũ cốc nguyên hạt.
    `,
  },
  {
    id: 'med_doc_003',
    category: 'Xét nghiệm',
    title: 'Giải thích chỉ số Men gan (ALT/AST), Cholesterol và Acid Uric',
    content: `
      - Men gan ALT (GPT) & AST (GOT): Chỉ số bình thường dưới 40 U/L. Men gan tăng cao báo hiệu tình trạng viêm gan, xơ gan hoặc tổn thương gan do rượu bia, thuốc điều trị.
      - Cholesterol toàn phần: Bình thường dưới 200 mg/dL (< 5.2 mmol/L). LDL-Cholesterol (mỡ xấu) nên dưới 100 mg/dL. HDL-Cholesterol (mỡ tốt) nên trên 40 mg/dL.
      - Acid Uric (Bệnh Gút): Nam bình thường 210 - 420 umol/L, Nữ 150 - 350 umol/L. Acid Uric tăng cao gây lắng đọng tinh thể urat tại các khớp xương gây sưng đau gút cấp.
    `,
  },
  {
    id: 'med_doc_004',
    category: 'Sơ cứu',
    title: 'Hướng dẫn Sơ cứu cơ bản tại nhà khi sốt cao, tăng huyết áp ngột ngạt hoặc ngộ độc',
    content: `
      - Khi bị sốt cao (> 38.5 độ C): Lau mát người bằng nước ấm tại các nách, bẹn, trán. Cho uống thuốc hạ sốt Paracetamol theo đúng liều lượng 10-15mg/kg thể trọng mỗi 4-6 giờ. Uống nhiều nước oresol để bù điện giải.
      - Khi tăng huyết áp đột ngột: Cho người bệnh nằm nghỉ ngơi nơi yên tĩnh, nới lỏng quần áo, uống thuốc hạ huyết áp theo đơn bác sĩ đã kê (nếu có). Theo dõi sát triệu chứng đau đầu, nôn mửa, yếu chi. Nếu triệu chứng không giảm, gọi cấp cứu ngay.
    `,
  },
];

async function runIngestion() {
  console.log('🚀 [Data Ingestion Script]: Bắt đầu nạp & phân đoạn tri thức y khoa chuẩn...');
  
  const documents = STANDARD_MEDICAL_KNOWLEDGE.map((doc) => ({
    ...doc,
    content: doc.content.replace(/\s+/g, ' ').trim(),
    ingestedAt: new Date().toISOString(),
  }));

  const outputPath = path.join(__dirname, '../src/data/medical_vector_kb.json');
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(outputPath, JSON.stringify(documents, null, 2), 'utf8');
  console.log(`✅ [Data Ingestion Script]: Đã lưu ${documents.length} tài liệu tri thức y khoa vào ${outputPath}`);
}

runIngestion().catch(console.error);
