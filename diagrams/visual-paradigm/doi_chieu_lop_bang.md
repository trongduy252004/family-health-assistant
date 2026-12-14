# Đối chiếu lớp ↔ bảng CSDL (Family Health Assistant)

Sinh tự động từ `backend/src/models/*.ts` và lược đồ PostgreSQL đang chạy; script kiểm chéo báo **khớp 100%**:
mỗi thuộc tính ứng đúng 1 cột, cột nào cũng có thuộc tính, mọi khoá ngoại là thuộc tính đối tượng, constructor đầy đủ nhận mọi thuộc tính trừ `id`.

Quy ước (theo mẫu của cô): thuộc tính `#` (protected); khoá ngoại → thuộc tính đối tượng (vd. `# familyMember: FamilyMember`);
mỗi lớp có 2 phương thức khởi tạo `+ Lớp()` và `+ Lớp(tất cả thuộc tính trừ id)`; danh sách `List<…>` chỉ giữ cho quan hệ hợp thành / n‑n mà ứng dụng thật sự dùng.

## AIConversation ↔ `ai_conversations`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # user | User | user_id | UUID | FK → users, NOT NULL |
| # role | String | role | VARCHAR(10) |  |
| # content | String | content | TEXT | NOT NULL |
| # intent | String | intent | VARCHAR(50) |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |

## Family ↔ `families`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # name | String | name | VARCHAR(100) | NOT NULL |
| # inviteCode | String | invite_code | VARCHAR(20) | UNIQUE, NOT NULL |
| # creator | User | created_by | UUID | FK → users |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |

## FamilyMember ↔ `family_members`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # family | Family | family_id | UUID | FK → families |
| # user | User | user_id | UUID | FK → users |
| # displayName | String | display_name | VARCHAR(100) | NOT NULL |
| # role | String | role | VARCHAR(50) | NOT NULL |
| # isDependent | boolean | is_dependent | BOOLEAN |  |
| # manager | User | managed_by | UUID | FK → users |
| # relationship | String | relationship | VARCHAR(50) |  |
| # dateOfBirth | LocalDate | date_of_birth | DATE |  |
| # joinedAt | LocalDateTime | joined_at | TIMESTAMPTZ |  |
| # managerIds | List&lt;String&gt; | manager_ids | UUID[] |  |
| # vaccineHiddenDiseases | List&lt;String&gt; | vaccine_hidden_diseases | TEXT[] | NOT NULL |

## LabResult ↔ `lab_results`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # medicalRecord | MedicalRecord | medical_record_id | UUID | FK → medical_records, NOT NULL |
| # testName | String | test_name | VARCHAR(150) | NOT NULL |
| # resultValue | String | result_value | VARCHAR(50) | NOT NULL |
| # unit | String | unit | VARCHAR(30) |  |
| # referenceRange | String | reference_range | VARCHAR(80) |  |
| # flag | String | flag | VARCHAR(10) |  |
| # sortOrder | int | sort_order | INT |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |

## MedicalExpense ↔ `medical_expenses`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # medicalRecord | MedicalRecord | medical_record_id | UUID | FK → medical_records |
| # familyMember | FamilyMember | family_member_id | UUID | FK → family_members, NOT NULL |
| # category | String | category | VARCHAR(100) |  |
| # consultationFee | double | consultation_fee | NUMERIC(12,2) |  |
| # labTestFee | double | lab_test_fee | NUMERIC(12,2) |  |
| # medicineFee | double | medicine_fee | NUMERIC(12,2) |  |
| # insuranceCovered | double | insurance_covered | NUMERIC(12,2) |  |
| # totalAmount | double | total_amount | NUMERIC(12,2) | NOT NULL |
| # expenseDate | LocalDate | expense_date | DATE | NOT NULL |
| # notes | String | notes | TEXT |  |
| # receiptUrl | String | receipt_url | TEXT |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |

## MedicalRecord ↔ `medical_records`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # familyMember | FamilyMember | family_member_id | UUID | FK → family_members, NOT NULL |
| # recorder | User | recorded_by | UUID | FK → users, NOT NULL |
| # medicalFacility | String | medical_facility | VARCHAR(255) | NOT NULL |
| # recordType | String | record_type | VARCHAR(100) | NOT NULL |
| # reasonForVisit | String | reason_for_visit | TEXT | NOT NULL |
| # preliminaryDiagnosis | String | preliminary_diagnosis | TEXT |  |
| # doctorConclusion | String | doctor_conclusion | TEXT |  |
| # documentImageUrl | String | document_image_url | TEXT |  |
| # examinationDate | LocalDate | examination_date | DATE | NOT NULL |
| # department | String | department | VARCHAR(150) |  |
| # doctorName | String | doctor_name | VARCHAR(150) |  |
| # icdCode | String | icd_code | VARCHAR(20) |  |
| # followUpDate | LocalDate | follow_up_date | DATE |  |
| # admissionDate | LocalDate | admission_date | DATE |  |
| # dischargeDate | LocalDate | discharge_date | DATE |  |
| # details | String | details | JSONB |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |
| # updatedAt | LocalDateTime | updated_at | TIMESTAMPTZ |  |
| # prescriptions | List&lt;Prescription&gt; | — | — | hợp thành (không có cột, nạp từ bảng con) |
| # labResults | List&lt;LabResult&gt; | — | — | hợp thành (không có cột, nạp từ bảng con) |
| # expenses | List&lt;MedicalExpense&gt; | — | — | kết tập (không có cột, nạp từ bảng con) |

## Medication ↔ `medications`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # prescription | Prescription | prescription_id | UUID | FK → prescriptions, NOT NULL |
| # name | String | name | VARCHAR(150) | NOT NULL |
| # dosage | String | dosage | VARCHAR(50) | NOT NULL |
| # frequency | String | frequency | VARCHAR(100) | NOT NULL |
| # timing | String | timing | JSONB | NOT NULL |
| # instructions | String | instructions | VARCHAR(50) |  |
| # totalQuantity | String | total_quantity | VARCHAR(100) |  |
| # usageInstructions | String | usage_instructions | TEXT |  |
| # startDate | LocalDate | start_date | DATE | NOT NULL |
| # endDate | LocalDate | end_date | DATE |  |

## PendingRegistration ↔ `pending_registrations`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # email | String | email | VARCHAR(100) | PK |
| # fullName | String | full_name | VARCHAR(100) | NOT NULL |
| # phone | String | phone | VARCHAR(20) |  |
| # passwordHash | String | password_hash | VARCHAR(255) | NOT NULL |
| # otpCode | String | otp_code | VARCHAR(10) | NOT NULL |
| # otpExpiresAt | LocalDateTime | otp_expires_at | TIMESTAMPTZ | NOT NULL |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |

## Prescription ↔ `prescriptions`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # medicalRecord | MedicalRecord | medical_record_id | UUID | FK → medical_records, NOT NULL |
| # prescriptionName | String | prescription_name | VARCHAR(150) |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |
| # medications | List&lt;Medication&gt; | — | — | hợp thành (không có cột, nạp từ bảng con) |

## Reminder ↔ `reminders`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # familyMember | FamilyMember | family_member_id | UUID | FK → family_members, NOT NULL |
| # creator | User | created_by | UUID | FK → users, NOT NULL |
| # medicalRecord | MedicalRecord | medical_record_id | UUID | FK → medical_records |
| # reminderType | String | reminder_type | VARCHAR(100) | NOT NULL |
| # title | String | title | VARCHAR(200) | NOT NULL |
| # notes | String | notes | TEXT |  |
| # frequencyType | String | frequency_type | VARCHAR(20) | NOT NULL |
| # reminderTimes | List&lt;LocalTime&gt; | reminder_times | TIME[] | NOT NULL |
| # customDays | List&lt;Integer&gt; | custom_days | INTEGER[] |  |
| # startDate | LocalDate | start_date | DATE |  |
| # endDate | LocalDate | end_date | DATE |  |
| # isActive | boolean | is_active | BOOLEAN |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |
| # recentLogs | List&lt;ReminderLog&gt; | — | — | hợp thành (không có cột, nạp từ bảng con) |

## ReminderLog ↔ `reminder_logs`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # reminder | Reminder | reminder_id | UUID | FK → reminders, NOT NULL |
| # scheduledTime | LocalDateTime | scheduled_time | TIMESTAMPTZ | NOT NULL |
| # status | String | status | VARCHAR(20) |  |
| # actionTime | LocalDateTime | action_time | TIMESTAMPTZ |  |

## TreatmentDoseLog ↔ `treatment_dose_logs`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # roadmap | TreatmentRoadmap | roadmap_id | UUID | FK → treatment_roadmaps, NOT NULL |
| # medication | TreatmentMedication | medication_id | UUID | FK → treatment_medications |
| # logDate | LocalDate | log_date | DATE | NOT NULL |
| # timeSlot | String | time_slot | VARCHAR(20) | NOT NULL |
| # status | String | status | VARCHAR(20) | NOT NULL |
| # loggedAt | LocalDateTime | logged_at | TIMESTAMPTZ |  |

## TreatmentMedication ↔ `treatment_medications`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # roadmap | TreatmentRoadmap | roadmap_id | UUID | FK → treatment_roadmaps, NOT NULL |
| # name | String | name | VARCHAR(150) | NOT NULL |
| # dosage | String | dosage | VARCHAR(50) | NOT NULL |
| # timing | String | timing | JSONB | NOT NULL |
| # instructions | String | instructions | VARCHAR(50) | NOT NULL |
| # advanceAlertMinutes | int | advance_alert_minutes | INT |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |

## TreatmentRoadmap ↔ `treatment_roadmaps`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # familyMember | FamilyMember | family_member_id | UUID | FK → family_members, NOT NULL |
| # creator | User | created_by | UUID | FK → users, NOT NULL |
| # title | String | title | VARCHAR(200) | NOT NULL |
| # diagnosis | String | diagnosis | TEXT |  |
| # startDate | LocalDate | start_date | DATE | NOT NULL |
| # endDate | LocalDate | end_date | DATE | NOT NULL |
| # cycleDaysOn | int | cycle_days_on | INT |  |
| # cycleDaysOff | int | cycle_days_off | INT |  |
| # status | String | status | VARCHAR(20) |  |
| # notes | String | notes | TEXT |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |
| # updatedAt | LocalDateTime | updated_at | TIMESTAMPTZ |  |
| # medications | List&lt;TreatmentMedication&gt; | — | — | hợp thành (không có cột, nạp từ bảng con) |

## User ↔ `users`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # fullName | String | full_name | VARCHAR(100) | NOT NULL |
| # email | String | email | VARCHAR(100) | UNIQUE |
| # phone | String | phone | VARCHAR(15) | UNIQUE |
| # passwordHash | String | password_hash | VARCHAR(255) | NOT NULL |
| # dateOfBirth | LocalDate | date_of_birth | DATE |  |
| # gender | String | gender | VARCHAR(10) |  |
| # bloodType | String | blood_type | VARCHAR(5) |  |
| # height | double | height | NUMERIC(5,2) |  |
| # weight | double | weight | NUMERIC(5,2) |  |
| # allergies | String | allergies | TEXT |  |
| # underlyingConditions | String | underlying_conditions | TEXT |  |
| # emergencyPhone | String | emergency_phone | VARCHAR(20) |  |
| # emergencyContactName | String | emergency_contact_name | VARCHAR(100) |  |
| # avatarUrl | String | avatar_url | TEXT |  |
| # otpCode | String | otp_code | VARCHAR(10) |  |
| # otpExpiresAt | LocalDateTime | otp_expires_at | TIMESTAMPTZ |  |
| # isVerified | boolean | is_verified | BOOLEAN |  |
| # isDeleted | boolean | is_deleted | BOOLEAN |  |
| # deletedAt | LocalDateTime | deleted_at | TIMESTAMPTZ |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |
| # updatedAt | LocalDateTime | updated_at | TIMESTAMPTZ |  |

## VaccineDiseaseInfo ↔ `vaccine_disease_info`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # diseaseKey | String | disease_key | VARCHAR(160) | PK |
| # summary | String | summary | TEXT | NOT NULL |
| # transmission | String | transmission | TEXT | NOT NULL |
| # concern | String | concern | TEXT | NOT NULL |
| # causativeAgent | String | causative_agent | TEXT |  |
| # recommendedAge | String | recommended_age | TEXT |  |
| # vaccineScheduleDetail | String | vaccine_schedule_detail | TEXT |  |
| # sourceUrl | String | source_url | TEXT |  |
| # strainDetails | String | strain_details | TEXT |  |
| # updatedAt | LocalDateTime | updated_at | TIMESTAMPTZ |  |
| # catalogTemplates | List&lt;VaccineScheduleCatalog&gt; | — | — | n‑n qua `vaccine_schedule_catalog_diseases` (không có cột, nạp từ bảng con) |

## VaccineSchedule ↔ `vaccine_schedules`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # familyMember | FamilyMember | family_member_id | UUID | FK → family_members, NOT NULL |
| # medicalRecord | MedicalRecord | medical_record_id | UUID | FK → medical_records |
| # catalogTemplate | VaccineScheduleCatalog | catalog_template_id | UUID | FK → vaccine_schedule_catalog |
| # vaccineName | String | vaccine_name | VARCHAR(150) | NOT NULL |
| # diseasePrevented | String | disease_prevented | VARCHAR(255) | NOT NULL |
| # doseOrder | int | dose_order | INT | NOT NULL |
| # doseName | String | dose_name | VARCHAR(100) | NOT NULL |
| # targetAgeMonths | int | target_age_months | INT |  |
| # targetAgeGroup | String | target_age_group | VARCHAR(50) |  |
| # scheduledDate | LocalDate | scheduled_date | DATE |  |
| # status | String | status | VARCHAR(20) |  |
| # administeredDate | LocalDate | administered_date | DATE |  |
| # administeredLocation | String | administered_location | VARCHAR(200) |  |
| # batchNumber | String | batch_number | VARCHAR(50) |  |
| # notes | String | notes | TEXT |  |
| # advanceAlertDays | int | advance_alert_days | INT |  |
| # recurrenceMonths | int | recurrence_months | INT |  |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |
| # updatedAt | LocalDateTime | updated_at | TIMESTAMPTZ |  |

## VaccineScheduleCatalog ↔ `vaccine_schedule_catalog`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # templateKey | String | template_key | TEXT | UNIQUE, NOT NULL |
| # planKey | String | plan_key | TEXT | NOT NULL |
| # diseaseName | String | disease_name | VARCHAR(255) | NOT NULL |
| # diseaseKeys | List&lt;String&gt; | disease_keys | TEXT[] | NOT NULL |
| # vaccineLabel | String | vaccine_label | VARCHAR(200) | NOT NULL |
| # doseOrder | int | dose_order | INT | NOT NULL |
| # doseCount | int | dose_count | INT | NOT NULL |
| # doseName | String | dose_name | VARCHAR(150) | NOT NULL |
| # targetAgeMonths | int | target_age_months | INT | NOT NULL |
| # targetAgeDays | int | target_age_days | INT | NOT NULL |
| # targetAgeGroup | String | target_age_group | VARCHAR(120) | NOT NULL |
| # route | String | route | VARCHAR(30) | NOT NULL |
| # advanceAlertDays | int | advance_alert_days | INT | NOT NULL |
| # recurrenceMonths | int | recurrence_months | INT |  |
| # isActive | boolean | is_active | BOOLEAN | NOT NULL |
| # isDeprecated | boolean | is_deprecated | BOOLEAN | NOT NULL |
| # createdAt | LocalDateTime | created_at | TIMESTAMPTZ |  |
| # updatedAt | LocalDateTime | updated_at | TIMESTAMPTZ |  |
| # diseaseInfo | List&lt;VaccineDiseaseInfo&gt; | — | — | n‑n qua `vaccine_schedule_catalog_diseases` (không có cột, nạp từ bảng con) |

## VitalSign ↔ `vital_signs`

| Thuộc tính (lớp) | Kiểu Java | Cột CSDL | Kiểu SQL | Ghi chú |
|---|---|---|---|---|
| # id | String | id | UUID | PK |
| # familyMember | FamilyMember | family_member_id | UUID | FK → family_members, NOT NULL |
| # recorder | User | recorded_by | UUID | FK → users, NOT NULL |
| # systolicBp | int | systolic_bp | INT |  |
| # diastolicBp | int | diastolic_bp | INT |  |
| # bloodGlucose | double | blood_glucose | NUMERIC(5,2) |  |
| # glucoseState | String | glucose_state | VARCHAR(20) |  |
| # heartRate | int | heart_rate | INT |  |
| # temperature | double | temperature | NUMERIC(4,1) |  |
| # spo2 | int | spo2 | INT |  |
| # height | double | height | NUMERIC(5,2) |  |
| # weight | double | weight | NUMERIC(5,2) |  |
| # bmi | double | bmi | NUMERIC(4,2) |  |
| # customVitalName | String | custom_vital_name | VARCHAR(150) |  |
| # customVitalValue | String | custom_vital_value | VARCHAR(100) |  |
| # warningLevel | String | warning_level | VARCHAR(10) |  |
| # notes | String | notes | TEXT |  |
| # measuredAt | LocalDateTime | measured_at | TIMESTAMPTZ |  |

## Bảng nối n‑n `vaccine_schedule_catalog_diseases`

Không có lớp riêng: là quan hệ n‑n giữa `VaccineScheduleCatalog.diseaseInfo` và `VaccineDiseaseInfo.catalogTemplates`.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| template_id | UUID | PK, FK → vaccine_schedule_catalog |
| disease_key | VARCHAR(160) | PK, FK → vaccine_disease_info(disease_key) |
