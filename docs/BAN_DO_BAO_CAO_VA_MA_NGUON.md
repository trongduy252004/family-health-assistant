# Bản đồ đối chiếu báo cáo và mã nguồn – Nhóm N22

Tài liệu ôn tập cho buổi gặp cô (thứ 2, thứ 3 tuần sau) và buổi phản biện. Mục tiêu đúng như cô dặn:
**nắm rõ kiến trúc chương trình, hiểu code chạy thế nào, và chỉ ra được chỗ nào trong báo cáo ứng với chỗ nào trong code.**

Mở file này trong VS Code: mỗi đường dẫn đều bấm được và nhảy thẳng tới dòng code (dạng `file#Ldòng`).

---

## 0. Đối chiếu 4 việc cô giao

| Việc cô giao | Trạng thái | Ở đâu |
|---|---|---|
| 1. Hoàn tất tài liệu, bổ sung sơ đồ kiến trúc | Xong | Báo cáo CapNhat10, mục **3.4 Sơ đồ kiến trúc**: 3.4.1 kiến trúc tổng thể (Hình 3.40), 3.4.2 kiến trúc phân lớp (Hình 3.41), 3.4.3 luồng trợ lý AI (Hình 3.42), 3.4.4 mô hình triển khai (Hình 3.43) |
| 2. Hoàn tất demo, kịch bản demo | Xong | `N22_KichBanDemo_PhanBien_v5.docx` (~20 phút, có phân công, phương án dự phòng, câu hỏi hay gặp) |
| 3. Triển khai cho người dùng thật | Đang chạy | Bản web trên Railway: https://family-health-assistant-production-9491b214.up.railway.app – đăng ký bằng email thật, mã OTP gửi qua Brevo. Điện thoại mở bằng trình duyệt là dùng được. Có cấu hình tạo APK Android (`mobile/eas.json`, mục 7) |
| 4. Làm slide | Xong | `N22_..._Slide_v2.pptx` (22 slide) |

---

## 1. Kiến trúc trong một hình (báo cáo mục 3.4.1, 3.4.2)

```
[Ứng dụng React Native – mobile/]                     [Máy chủ Node.js/Express – backend/]
 Màn hình (screens/*)                                   server.ts  → gắn các nhóm route /api/...
   │ gọi                                                  │
 Dịch vụ API (api/*.service.ts)                          routes/*.routes.ts  → authenticateToken (JWT)
   │ dùng chung                                           │
 api/client.ts  (axios + gắn JWT + đổi máy chủ dự phòng) ─HTTPS/JSON→ controllers/*.controller.ts
                                                          │   ├─ kiểm tra quyền: checkMemberOperationPermission
                                                          │   ├─ kiểm tra dữ liệu, nghiệp vụ, utils/*
                                                          │   └─ services/* (AI, xu hướng, tuân thủ, email, embedding)
                                                          │
                                                        config/db.ts  (pg Pool, SQL có tham số, tạo bảng)
                                                          │
                                                        PostgreSQL (20 bảng)      Gemini API, Brevo (email)
```

**Tầng nào nằm ở thư mục nào** (đúng với Hình 3.41 và đoạn a–d của mục 3.4.2):

| Tầng trong báo cáo | Thư mục / file | Ghi chú cần nói được |
|---|---|---|
| Presentation | [mobile/src/screens](../mobile/src/screens), [mobile/src/components](../mobile/src/components), [mobile/src/navigation](../mobile/src/navigation), [mobile/src/context](../mobile/src/context) | Context giữ trạng thái dùng chung: tài khoản ([AuthContext](../mobile/src/context/AuthContext.tsx)), nhóm gia đình và thành viên đang chọn ([FamilyContext](../mobile/src/context/FamilyContext.tsx)), thông báo/chuông nhắc ([NotificationContext](../mobile/src/context/NotificationContext.tsx)) |
| (cầu nối) | [mobile/src/api/client.ts](../mobile/src/api/client.ts) | Interceptor gửi đi tự gắn `Authorization: Bearer <JWT>` ([dòng 144](../mobile/src/api/client.ts#L144)); interceptor nhận về xử lý 401 và đổi sang máy chủ dự phòng khi mất mạng ([dòng 167](../mobile/src/api/client.ts#L167)) |
| Business | [backend/src/routes](../backend/src/routes), [middlewares/auth.middleware.ts](../backend/src/middlewares/auth.middleware.ts), [controllers](../backend/src/controllers), [services](../backend/src/services), [utils](../backend/src/utils) | Mỗi phân hệ = 1 file route + 1 controller. Controller vừa kiểm tra quyền, vừa kiểm tra dữ liệu, vừa gọi SQL. Phần logic dùng chung tách ra `services/` (AI, xu hướng, tuân thủ, email, embedding) và `utils/` (ngưỡng sinh hiệu, BMI, giãn cách mũi tiêm) |
| Persistence | [backend/src/config/db.ts](../backend/src/config/db.ts) | `pool` dùng chung; mọi câu SQL dùng tham số `$1, $2` (chống SQL injection); [initDbSchema](../backend/src/config/db.ts#L39) tạo/cập nhật 20 bảng khi máy chủ khởi động |
| Database | PostgreSQL trên Railway | 20 bảng, khóa ngoại, ràng buộc CHECK, UNIQUE |

> Nếu bị hỏi "service ở đâu?": dự án **không** tách service cho mọi phân hệ. Các phân hệ CRUD (bệnh án, sinh hiệu, lịch nhắc, chi phí, tiêm chủng) đặt logic trong controller và dùng hàm ở `utils/`. Chỉ phần nghiệp vụ dùng chung hoặc phức tạp mới tách thành service. Báo cáo mục 3.4.2 đã ghi đúng như vậy.

---

## 2. Theo dõi một yêu cầu từ đầu đến cuối (nên thuộc để giải thích)

### Ví dụ A – UC12.1 Thêm chỉ số sinh hiệu (báo cáo Bảng đặc tả UC12.1, kiểm thử mục 4.3.3)

1. Người dùng bấm Lưu trong [AddVitalModal.tsx – handleSubmit](../mobile/src/screens/vitals/AddVitalModal.tsx#L514). Màn hình kiểm tra sơ bộ rồi gọi `vitalsService.addVitalSign(payload)` ([dòng 630](../mobile/src/screens/vitals/AddVitalModal.tsx#L630)).
2. [vitals.service.ts](../mobile/src/api/vitals.service.ts#L26) gửi `POST /api/vitals` qua `apiClient`; JWT được gắn tự động.
3. Máy chủ: [server.ts](../backend/src/server.ts) chuyển `/api/vitals` cho [vitalSign.routes.ts](../backend/src/routes/vitalSign.routes.ts), qua `authenticateToken` ([auth.middleware.ts](../backend/src/middlewares/auth.middleware.ts)) – sai hoặc hết hạn token thì trả 403.
4. [addVitalSign](../backend/src/controllers/vitalSign.controller.ts#L38):
   - `checkMemberOperationPermission` ([family.controller.ts#L1407](../backend/src/controllers/family.controller.ts#L1407)) – đúng quy tắc phân quyền trong báo cáo (thành viên chỉ sửa dữ liệu của mình và hồ sơ phụ thuộc mình quản lý; trưởng/phó nhóm quản lý cả nhà).
   - [validateVitalRanges](../backend/src/controllers/vitalSign.controller.ts#L21) – giới hạn giá trị ở Bảng 1.2 (ví dụ đường huyết 0,5–600, dưới 35 hiểu là mmol/L).
   - [assessVitalWarningLevel](../backend/src/utils/healthCalculator.ts#L21) – xếp mức bình thường/cảnh báo/nguy hiểm theo Bảng ngưỡng mục 2.4.1 (huyết áp bình thường khi < 130/80). Vùng chuẩn trên biểu đồ ([TrendChart.tsx#L192](../mobile/src/components/common/TrendChart.tsx#L192)) và dòng "Bình thường" trên thẻ phân tích ([healthInsights.service.ts#L116](../backend/src/services/healthInsights.service.ts#L116)) dùng cùng ngưỡng này: tâm thu 90–129, tâm trương 60–79 mmHg; [calculateBMI](../backend/src/utils/healthCalculator.ts#L15) – mục 2.4.2.
   - `INSERT INTO vital_signs ...` bằng câu SQL có tham số.
5. Bảng `vital_signs` có ràng buộc CHECK cho khoảng giá trị (mục 3.3.2), nên dữ liệu sai bị chặn cả ở tầng CSDL.

### Ví dụ B – UC09.1 Thêm bệnh án (có giao dịch)

- Màn hình [AddMedicalRecordModal.tsx](../mobile/src/screens/records/AddMedicalRecordModal.tsx) → `POST /api/medical-records` → [createMedicalRecord](../backend/src/controllers/medicalRecord.controller.ts#L48).
- Lưu bệnh án, đơn thuốc, chỉ số xét nghiệm, chi phí trong **một giao dịch** `BEGIN … COMMIT` ([dòng 110](../backend/src/controllers/medicalRecord.controller.ts#L110)–[237](../backend/src/controllers/medicalRecord.controller.ts#L237)); lỗi giữa chừng thì `ROLLBACK`, không để lại bệnh án thiếu phần. Đây là ý "dùng giao dịch" ở Persistence Layer (3.4.2 c).
- Cảnh báo tương tác thuốc (UC09.6) chạy **ngay lúc nhập đơn**: [DrugInteractionBanner](../mobile/src/components/common/DrugInteractionBanner.tsx) gọi `POST /api/ai/drug-interaction` → [checkDrugInteractions](../backend/src/services/ai.service.ts#L785): tra bảng cặp thuốc cục bộ trước ([checkDrugInteractionsLocal](../backend/src/services/ai.service.ts#L740)), sau đó mới hỏi AI. Cảnh báo chỉ để tham khảo, không chặn việc lưu.
- Sau khi lưu, app tự tạo lịch nhắc uống thuốc từ đơn; giờ nhắc suy ra từ "cách dùng" bằng [deriveScheduleFromUsage](../mobile/src/utils/prescriptionUsage.ts#L46) (quy tắc cố định, không gọi AI).

---

## 3. Luồng trợ lý AI (báo cáo mục 3.4.3, Hình 3.42; lý thuyết 2.3.1, 2.3.2, 2.3.5)

`POST /api/ai/chat` → [askAssistant](../backend/src/controllers/ai.controller.ts#L16):

1. **Yêu cầu thao tác** ("tạo lịch nhắc…", "ghi huyết áp…"): [looksLikeAgentRequest](../backend/src/services/aiAgent.service.ts#L60) nhận ra → [runHealthAgent](../backend/src/services/aiAgent.service.ts#L1003). Agent **gọi lại chính các controller** (createReminder, addVitalSign…), nên dùng chung kiểm tra quyền và dữ liệu như khi bấm tay. Xoá dữ liệu phải xác nhận lại bằng mã ký JWT ([confirmAgentDelete](../backend/src/services/aiAgent.service.ts#L627)).
2. **Câu hỏi**: [generateHealthAdvice](../backend/src/services/ai.service.ts#L170):
   - Nhận diện ý định – [detectIntent](../backend/src/services/ai.service.ts#L148) (8 loại).
   - **Hàng rào chuyên môn** (2.3.5): câu hỏi ngoài y tế bị từ chối ngay, không gọi AI ([dòng 181](../backend/src/services/ai.service.ts#L181)).
   - **Ngữ cảnh thành viên**: [buildMemberHealthContext](../backend/src/services/healthInsights.service.ts#L694) – hồ sơ, dị ứng, thuốc đang dùng, bệnh án, tiêm chủng, xu hướng sinh hiệu 30 ngày, tuân thủ thuốc 14 ngày.
   - **RAG** (2.3.2): [retrieveRAGContext](../backend/src/services/ai.service.ts#L105) – biến câu hỏi thành vector ([getTextEmbedding](../backend/src/services/embedding.service.ts#L133)), so cosine ([cosineSimilarity](../backend/src/services/embedding.service.ts#L57)) với kho tri thức `backend/src/data/medical_vector_kb.json` và `faq.json` ([rankKnowledgeDocs](../backend/src/services/embedding.service.ts#L148), [findSimilarFaq](../backend/src/services/embedding.service.ts#L166)). Embedding lỗi thì chuyển sang chấm điểm từ khoá ([keywordRank](../backend/src/services/ai.service.ts#L77)).
   - Lấy **6 tin gần nhất** làm lịch sử hội thoại ([dòng 234](../backend/src/services/ai.service.ts#L234)).
   - Gọi Gemini qua [callGemini](../backend/src/services/ai.service.ts#L27). Có danh sách mô hình dự phòng: `gemini-flash-lite-latest` → `gemini-3.5-flash` → `gemini-flash-latest`; mô hình này lỗi hoặc hết hạn mức thì tự thử mô hình kế tiếp. Đọc ảnh giấy tờ dùng cùng thứ tự ([VISION_MODELS](../backend/src/services/geminiVision.ts#L25)); riêng mô hình lite nếu báo quá tải (503) thì thử lại 1 lần sau 1,5 giây rồi mới chuyển mô hình.
   - Lưu câu hỏi/trả lời vào bảng `ai_conversations`, mỗi người giữ tối đa **300 tin** ([dòng 300–309](../backend/src/services/ai.service.ts#L300)).
3. Màn hình: [AIChatScreen.tsx](../mobile/src/screens/ai/AIChatScreen.tsx).

**Các tính năng AI khác:**

| Tính năng | Báo cáo | Code |
|---|---|---|
| Quét giấy tờ y tế (OCR đa phương thức) | UC10, 2.3.3 | [ocrScanDocument](../backend/src/controllers/ai.controller.ts#L76) → [scanMedicalDocumentImage](../backend/src/services/ai.service.ts#L559), chuẩn hoá bằng [normalizeScannedDocument](../backend/src/services/ai.service.ts#L450); app: [OCRScanModal](../mobile/src/components/common/OCRScanModal.tsx), [MedicalDocumentCameraModal](../mobile/src/components/common/MedicalDocumentCameraModal.tsx) |
| Nhập sinh hiệu bằng giọng nói / ảnh máy đo | UC13, 2.3.6 | [parseHealthLogFromVoiceText](../backend/src/services/aiAutomation.service.ts#L178), [parseHealthLogFromMeterImage](../backend/src/services/aiAutomation.service.ts#L363); app: [VoiceHealthLoggerModal](../mobile/src/components/ai/VoiceHealthLoggerModal.tsx) |
| Phân tích xu hướng sinh hiệu | UC12.5, 2.3.4 | [analyzeVitalsTrend](../backend/src/services/healthInsights.service.ts#L354) (thống kê tính trước, AI chỉ viết nhận xét) |
| Tỷ lệ tuân thủ thuốc | UC16, 2.4.3 | [computeMedicationAdherence](../backend/src/services/healthInsights.service.ts#L518) – đối chiếu số cữ cần uống với nhật ký "Đã uống"/"Bỏ qua" |
| Đối chiếu khám định kỳ | UC11 | [reviewPeriodicExams](../backend/src/services/healthInsights.service.ts#L861); app: [PeriodicCompareModal](../mobile/src/screens/records/PeriodicCompareModal.tsx) |
| Sàng lọc triệu chứng | UC23 | [conductSymptomTriage](../backend/src/services/ai.service.ts#L979); app: [SymptomCheckerModal](../mobile/src/components/common/SymptomCheckerModal.tsx) |
| Tóm tắt bệnh án cho bác sĩ | UC24 | [generateDoctorVisitClinicalSummary](../backend/src/services/aiAutomation.service.ts#L523); app: [DoctorVisitSummaryModal](../mobile/src/components/ai/DoctorVisitSummaryModal.tsx) |

---

## 4. Bảng đối chiếu use case → màn hình → API → code → bảng CSDL (báo cáo 3.1.3, 3.1.4)

| UC | Màn hình (mobile/src) | API | Hàm xử lý (backend/src) | Bảng chính |
|---|---|---|---|---|
| UC01 Đăng ký | [RegisterScreen](../mobile/src/screens/auth/RegisterScreen.tsx) | `POST /auth/register`, `/verify-register-otp` | [register](../backend/src/controllers/auth.controller.ts#L46), [verifyRegisterOtp](../backend/src/controllers/auth.controller.ts#L173) | pending_registrations → users |
| UC02 Khôi phục mật khẩu | [ForgotPasswordScreen](../mobile/src/screens/auth/ForgotPasswordScreen.tsx) | `/auth/forgot-password`, `/verify-otp`, `/reset-password` | [forgotPassword](../backend/src/controllers/auth.controller.ts#L313), [resetPassword](../backend/src/controllers/auth.controller.ts#L474) | users |
| UC03 Đăng nhập | [LoginScreen](../mobile/src/screens/auth/LoginScreen.tsx) | `POST /auth/login` | [login](../backend/src/controllers/auth.controller.ts#L515) | users |
| UC04 Hồ sơ cá nhân (4.1–4.6) | [ProfileScreen](../mobile/src/screens/profile/ProfileScreen.tsx), [ChangePasswordModal](../mobile/src/screens/profile/ChangePasswordModal.tsx), [SeniorModeContext](../mobile/src/context/SeniorModeContext.tsx) | `/auth/me`, `/profile`, `/avatar`, `/change-password`, `/request-delete-account` | [updateProfile](../backend/src/controllers/auth.controller.ts#L718), [changePassword](../backend/src/controllers/auth.controller.ts#L814), [requestDeleteAccount](../backend/src/controllers/auth.controller.ts#L855) | users |
| UC05–07 Tạo / tham gia / rời nhóm | [FamilyModal](../mobile/src/screens/family/FamilyModal.tsx) | `/family/create`, `/join`, `/scan-qr`, `/leave` | [createFamily](../backend/src/controllers/family.controller.ts#L11), [joinFamilyByCode](../backend/src/controllers/family.controller.ts#L94), [leaveFamily](../backend/src/controllers/family.controller.ts#L896) | families, family_members |
| UC08 Hồ sơ phụ thuộc | FamilyModal | `/family/dependent`, `/transfer-manager`, `/graduate-dependent` | [createDependentProfile](../backend/src/controllers/family.controller.ts#L404), [transferDependentManager](../backend/src/controllers/family.controller.ts#L730), [graduateDependentProfile](../backend/src/controllers/family.controller.ts#L1203) | family_members |
| UC09 Bệnh án | [MedicalRecordsScreen](../mobile/src/screens/records/MedicalRecordsScreen.tsx), [AddMedicalRecordModal](../mobile/src/screens/records/AddMedicalRecordModal.tsx) | `/medical-records` (POST/GET/PUT/DELETE) | [createMedicalRecord](../backend/src/controllers/medicalRecord.controller.ts#L48), [updateMedicalRecord](../backend/src/controllers/medicalRecord.controller.ts#L442), [deleteMedicalRecord](../backend/src/controllers/medicalRecord.controller.ts#L700) | medical_records, prescriptions, medications, lab_results, medical_expenses |
| UC10 Quét giấy tờ | OCRScanModal | `/ai/ocr-scan`, `/ai/scan-prescription` | xem mục 3 | – |
| UC11 Đối chiếu định kỳ | PeriodicCompareModal | `/ai/periodic-review/:memberId` | [periodicReviewHandler](../backend/src/controllers/ai.controller.ts#L281) | medical_records, lab_results |
| UC12 Sinh hiệu | [VitalsScreen](../mobile/src/screens/vitals/VitalsScreen.tsx), [AddVitalModal](../mobile/src/screens/vitals/AddVitalModal.tsx), [TrendChart](../mobile/src/components/common/TrendChart.tsx) | `/vitals`, `/insights/vitals-trend/:id` | [addVitalSign](../backend/src/controllers/vitalSign.controller.ts#L38), [updateVitalSign](../backend/src/controllers/vitalSign.controller.ts#L166), [getVitalsTrend](../backend/src/controllers/insights.controller.ts#L29) | vital_signs |
| UC14 SOS | [SOSHoldingOverlay](../mobile/src/components/common/SOSHoldingOverlay.tsx), [SOSModal](../mobile/src/components/common/SOSModal.tsx), [sosHelper](../mobile/src/utils/sosHelper.ts) | `POST /emergency/sos` | [triggerSOS](../backend/src/controllers/emergency.controller.ts#L8) | (cảnh báo giữ trong bộ nhớ máy chủ, tối đa 30 tin – không có bảng) |
| UC15 Lịch nhắc | [RemindersScreen](../mobile/src/screens/reminders/RemindersScreen.tsx), [AddReminderModal](../mobile/src/screens/reminders/AddReminderModal.tsx), [MonthCalendarView](../mobile/src/screens/reminders/MonthCalendarView.tsx) | `/reminders` | [createReminder](../backend/src/controllers/reminder.controller.ts#L61), [updateReminder](../backend/src/controllers/reminder.controller.ts#L310), [deleteReminder](../backend/src/controllers/reminder.controller.ts#L275) | reminders |
| UC16 Xác nhận uống thuốc | [MedicalAlarmModal](../mobile/src/components/common/MedicalAlarmModal.tsx), [ReminderCard](../mobile/src/components/reminders/ReminderCard.tsx), [notifications.ts](../mobile/src/utils/notifications.ts) | `POST/DELETE /reminders/:id/log` | [logReminderAction](../backend/src/controllers/reminder.controller.ts#L177), [undoReminderLog](../backend/src/controllers/reminder.controller.ts#L245) | reminder_logs (UNIQUE chống ghi trùng lượt) |
| UC17 Lộ trình điều trị | [TreatmentRoadmapView](../mobile/src/screens/treatment/TreatmentRoadmapView.tsx) | `/treatment/roadmaps`, `/log-dose` | [createTreatmentRoadmap](../backend/src/controllers/treatment.controller.ts#L92), [logTreatmentDose](../backend/src/controllers/treatment.controller.ts#L305) | treatment_roadmaps, treatment_medications, treatment_dose_logs |
| UC18 Sổ tiêm chủng | [VaccineScheduleView](../mobile/src/screens/vaccine/VaccineScheduleView.tsx), [VaccineDiseaseDetailsScreen](../mobile/src/screens/vaccine/VaccineDiseaseDetailsScreen.tsx), [AddDoseForDiseaseModal](../mobile/src/screens/vaccine/AddDoseForDiseaseModal.tsx) | `/vaccine/generate/:id`, `/record/:id`, `/custom` | [generateVaccineSchedule](../backend/src/controllers/vaccine.controller.ts#L200), [recordVaccineShot](../backend/src/controllers/vaccine.controller.ts#L305), [addCustomVaccine](../backend/src/controllers/vaccine.controller.ts#L433), giãn cách mũi: [checkDoseInterval](../backend/src/utils/vaccineIntervalRules.ts#L350) | vaccine_schedules, vaccine_schedule_catalog, vaccine_disease_info |
| UC19 Tùy chỉnh mũi theo dõi | VaccineScheduleView, [VaccineTrackingModal](../mobile/src/screens/vaccine/VaccineTrackingModal.tsx) | `PUT /vaccine/tracking/:id` | [updateVaccineTracking](../backend/src/controllers/vaccine.controller.ts#L731) | family_members.vaccine_hidden_diseases |
| UC20 Chi phí | [ExpensesScreen](../mobile/src/screens/expenses/ExpensesScreen.tsx), [ExpenseForm](../mobile/src/components/expenses/ExpenseForm.tsx) | `/expenses` | [addMedicalExpense](../backend/src/controllers/expense.controller.ts#L7), [getFamilyExpensesStats](../backend/src/controllers/expense.controller.ts#L128) | medical_expenses |
| UC21 Báo cáo | [ReportsScreen](../mobile/src/screens/reports/ReportsScreen.tsx) | `/reports/family-summary/:id` | [getFamilySummaryReport](../backend/src/controllers/report.controller.ts#L21) | nhiều bảng |
| UC22–24 AI | xem mục 3 | `/ai/*` | xem mục 3 | ai_conversations |
| UC25 Mã mời / QR | [QRCodeModal](../mobile/src/components/common/QRCodeModal.tsx) | `GET /family/qr/:id` | [getFamilyQRCode](../backend/src/controllers/family.controller.ts#L866) | families.invite_code |
| UC26 Quản lý thành viên | FamilyModal | `/family/update-member`, `/remove-member` | [updateMemberProfile](../backend/src/controllers/family.controller.ts#L1088), [removeMember](../backend/src/controllers/family.controller.ts#L582) | family_members |
| UC27 Áp dụng phác đồ chung | VaccineScheduleView ("Thêm phác đồ mới") | `POST /vaccine/custom` (kèm `memberIds`) | [addCustomVaccine](../backend/src/controllers/vaccine.controller.ts#L433) | vaccine_schedules |
| UC28 Phân quyền | FamilyModal | `/family/assign-role`, `/transfer-owner` | [assignRole](../backend/src/controllers/family.controller.ts#L546), [transferOwner](../backend/src/controllers/family.controller.ts#L692) | family_members.role |
| UC29 Giải tán nhóm | FamilyModal | `POST /family/dissolve` | [dissolveFamily](../backend/src/controllers/family.controller.ts#L820) | families (trước khi xoá nhóm, đặt `family_id = NULL` để hồ sơ và dữ liệu sức khỏe của từng người không bị xoá theo – [dòng 844](../backend/src/controllers/family.controller.ts#L844)) |

---

## 5. Lý thuyết chương 2 nằm ở đâu trong code

| Mục báo cáo | Nội dung | Bằng chứng trong code |
|---|---|---|
| 2.2.1 | React Native + Expo, một mã nguồn cho Android/iOS/web | [mobile/package.json](../mobile/package.json), [mobile/app.json](../mobile/app.json) |
| 2.2.2 | REST API Express, JSON | [backend/src/server.ts](../backend/src/server.ts), [backend/src/routes](../backend/src/routes) |
| 2.2.3 | PostgreSQL, khóa ngoại, CHECK, giao dịch | [config/db.ts – initDbSchema](../backend/src/config/db.ts#L39) |
| 2.2.4 | JWT (hạn 7 ngày), bcrypt (10 vòng), OTP qua email (hạn 10 phút) | [auth.controller.ts](../backend/src/controllers/auth.controller.ts) dòng 8 (SALT_ROUNDS), 113 (OTP), 262 (JWT); [auth.middleware.ts](../backend/src/middlewares/auth.middleware.ts) |
| 2.2.5 | Thông báo cục bộ, chuông nhắc | [notifications.ts](../mobile/src/utils/notifications.ts), [NotificationContext](../mobile/src/context/NotificationContext.tsx), [MedicalAlarmModal](../mobile/src/components/common/MedicalAlarmModal.tsx) |
| 2.2.6 | Docker, Railway | [Dockerfile](../Dockerfile) (build 2 giai đoạn, chạy `node dist/server.js` cổng 5001), [railway.json](../railway.json); bản web nằm trong `backend/public/mobile` và do chính backend phục vụ |
| 2.3.1–2.3.6 | LLM, RAG, OCR, thống kê xu hướng, hàng rào, giọng nói | mục 3 ở trên |
| 2.4.1 | Ngưỡng sinh hiệu | [assessVitalWarningLevel](../backend/src/utils/healthCalculator.ts#L21) |
| 2.4.2 | BMI | [calculateBMI](../backend/src/utils/healthCalculator.ts#L15); app: [BMIGaugeChart](../mobile/src/components/profile/BMIGaugeChart.tsx) |
| 2.4.3 | Tỷ lệ tuân thủ | [computeMedicationAdherence](../backend/src/services/healthInsights.service.ts#L518) |
| 2.4.4 | Tương tác thuốc | [checkDrugInteractionsLocal](../backend/src/services/ai.service.ts#L740) + [checkDrugInteractions](../backend/src/services/ai.service.ts#L785) |
| 2.4.5 | Lịch tiêm theo độ tuổi (Thông tư 52/2025/TT-BYT) | dữ liệu: [vaccineScheduleTemplateSeed.ts](../backend/src/data/vaccineScheduleTemplateSeed.ts), [vaccineDiseaseInfoSeed.ts](../backend/src/data/vaccineDiseaseInfoSeed.ts); lập lịch: [generateVaccineSchedule](../backend/src/controllers/vaccine.controller.ts#L200) |

## 6. Chương 3 (lớp, CSDL) và chương 4 (giao diện, kiểm thử)

- **3.2 Mô hình lớp** ↔ kiểu dữ liệu TypeScript: [mobile/src/types/index.ts](../mobile/src/types/index.ts), [backend/src/types/index.ts](../backend/src/types/index.ts). Lớp trong báo cáo là mô hình nghiệp vụ; trong code mỗi lớp ứng với 1 bảng + 1 controller.
- **3.3 CSDL 20 bảng, 3.3.2 ràng buộc** ↔ [initDbSchema](../backend/src/config/db.ts#L39): `CREATE TABLE`, `REFERENCES … ON DELETE CASCADE`, các `CHECK` khoảng sinh hiệu/số tiền, chỉ mục UNIQUE chống ghi trùng lượt nhắc. Script bổ sung ràng buộc: [backend/scripts/migrations](../backend/scripts/migrations).
- **4.1 Luồng màn hình** ↔ [MainTabNavigator](../mobile/src/navigation/MainTabNavigator.tsx) (5 tab: Trang chủ, Sinh hiệu, Lịch nhắc, Trợ lý AI, Cá nhân), [RootNavigator](../mobile/src/navigation/RootNavigator.tsx) (chưa đăng nhập → AuthNavigator).
- **4.3 Kiểm thử**: 50 ca hộp đen trong báo cáo được thực hiện tay trên app. Có thêm bộ test API tự động [backend/scripts/test/api.test.js](../backend/scripts/test/api.test.js) – lần chạy gần nhất 33/33 ca đạt trên CSDL thử nghiệm riêng; test embedding: [embedding.test.ts](../backend/scripts/test/embedding.test.ts); đánh giá truy xuất: [eval-retrieval.ts](../backend/scripts/eval/eval-retrieval.ts).

---

## 7. Triển khai cho người dùng thật (việc 3 của cô)

- **Địa chỉ:** https://family-health-assistant-production-9491b214.up.railway.app – Railway tự build lại từ nhánh `develop` mỗi lần push.
- **Cách hoạt động:** Railway build [Dockerfile](../Dockerfile), chạy backend; backend vừa phục vụ API `/api/*` vừa phục vụ bản web của app ([server.ts](../backend/src/server.ts), đoạn `resolveStaticDir`). CSDL là PostgreSQL của Railway (biến `DATABASE_URL`). Email OTP gửi qua Brevo.
- **Người dùng mới:** mở địa chỉ trên (máy tính hoặc điện thoại), bấm "Đăng ký ngay", nhập email thật, nhập mã OTP gửi về email.
- **Bản Android:** `cd mobile && npx eas build -p android --profile preview` tạo file APK (cần đăng nhập tài khoản Expo của nhóm).
- **Rủi ro cần biết:** mô hình `gemini-flash-latest` hay quá tải (chờ tới 28 giây mới báo lỗi) nên được xếp cuối danh sách; app chạy chủ yếu bằng `gemini-flash-lite-latest` và `gemini-3.5-flash`. Trước buổi gặp nên kiểm tra lại hạn mức key hoặc chuẩn bị key dự phòng.

---

## 8. Câu hỏi về code hay bị hỏi và ý trả lời

| Câu hỏi | Ý trả lời (kèm chỗ chỉ cho cô xem) |
|---|---|
| Phân quyền làm ở đâu, có chặn được gọi API thẳng không? | Có. Kiểm tra ở **máy chủ**, không chỉ ẩn nút trên app: `authenticateToken` xác thực JWT, rồi `checkMemberOperationPermission` ([family.controller.ts#L1407](../backend/src/controllers/family.controller.ts#L1407)) kiểm tra vai trò trên từng thành viên. Bộ test API có ca "phó nhóm xoá trưởng nhóm", "thành viên giải tán nhóm" đều bị từ chối. |
| Mật khẩu lưu thế nào? | Băm bcrypt 10 vòng, không lưu mật khẩu gốc ([auth.controller.ts#L111](../backend/src/controllers/auth.controller.ts#L111)). |
| Chống SQL injection? | Mọi câu lệnh dùng tham số `$1, $2…` của thư viện `pg`, không ghép chuỗi. |
| Đăng ký chưa xác thực OTP thì sao? | Lưu tạm ở `pending_registrations`; chỉ khi nhập đúng OTP (hạn 10 phút) mới tạo bản ghi `users` ([verifyRegisterOtp](../backend/src/controllers/auth.controller.ts#L173)). |
| AI trả lời dựa vào đâu, có bịa không? | Ngữ cảnh gồm hồ sơ thật của thành viên + tri thức truy xuất bằng embedding (RAG) + hàng rào từ chối câu hỏi ngoài y tế + tuyên bố "chỉ tham khảo". Chỉ số thống kê (xu hướng, tuân thủ) do code tính, AI chỉ diễn giải. |
| Kho tri thức nằm ở đâu? | Hai tệp JSON trong `backend/src/data/`; vector được tính bằng Gemini Embedding và lưu đệm trong bộ nhớ khi máy chủ chạy – **không** nằm trong PostgreSQL (báo cáo 3.4.2 d). |
| Gemini lỗi/quá tải thì sao? | `callGemini` thử lần lượt các mô hình dự phòng; câu hỏi ngoài y tế bị chặn trước khi gọi AI; tương tác thuốc tra bảng cục bộ trước, không phụ thuộc AI; app báo "AI đang bận" thay vì treo. |
| SOS hoạt động thế nào? | Giữ nút 2,5 giây (thả tay sau 0,4 giây và trước 2,5 giây thì huỷ; chạm nhanh dưới 0,4 giây thì mở hộp thoại SOS để chọn gọi người thân hoặc 115 – [HomeScreen.tsx#L166](../mobile/src/screens/home/HomeScreen.tsx#L166)) → lấy vị trí GPS → `POST /emergency/sos` ([triggerSOS](../backend/src/controllers/emergency.controller.ts#L8)) ghép kèm hồ sơ y tế khẩn cấp (nhóm máu, dị ứng, bệnh nền), 5 thuốc gần nhất, link bản đồ. App của người thân tự đồng bộ mỗi 8 giây ([NotificationContext.tsx#L828](../mobile/src/context/NotificationContext.tsx#L828)) qua `GET /emergency/alerts/:familyId` nên nhận cảnh báo; có nút gọi người thân và 115. Hạn chế: cảnh báo giữ trong bộ nhớ máy chủ, khởi động lại máy chủ thì mất – nêu ở phần hướng phát triển (thông báo đẩy). |
| Nhắc uống thuốc chạy khi tắt app không? | Trên điện thoại dùng thông báo cục bộ của hệ điều hành (expo-notifications) đặt lịch sẵn, nên vẫn nhắc khi app đóng. Trên web chỉ nhắc khi đang mở trang. |
| Lưu bệnh án có thể bị lưu dở dang không? | Không, vì dùng giao dịch `BEGIN/COMMIT/ROLLBACK` ([medicalRecord.controller.ts#L110](../backend/src/controllers/medicalRecord.controller.ts#L110)). |
| Mất mạng tới máy chủ thì app làm gì? | `client.ts` thử máy chủ dự phòng khi lỗi mạng hoặc 502/504; lỗi nghiệp vụ (ví dụ 503 "AI đang bận") thì không đổi máy chủ ([client.ts#L167](../mobile/src/api/client.ts#L167)). |

---

## 9. Cách ôn trong 1 tuần (gợi ý)

1. **Mỗi bạn tự mở app và chạy lại 2 ví dụ ở mục 2**, vừa bấm vừa mở đúng file/dòng tương ứng.
2. Mỗi bạn nhận phần mình commit (theo kịch bản demo: Duy – tài khoản, nhóm, bệnh án, trợ lý AI; Trường – sinh hiệu, lịch nhắc, tiêm chủng, chi phí, báo cáo). Với mỗi UC của mình, thuộc 1 dòng ở bảng mục 4: màn hình nào → API nào → hàm nào → bảng nào.
3. Tập trả lời bảng câu hỏi mục 8 cho nhau, mỗi câu dưới 1 phút, có mở code chứng minh.
4. Trước buổi gặp: kiểm tra bản Railway đăng nhập được, AI trả lời được (hạn mức Gemini), có video dự phòng.
