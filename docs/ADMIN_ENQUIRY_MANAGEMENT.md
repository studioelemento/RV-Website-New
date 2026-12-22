# Admin Enquiry Management

- **Route**: `/enquiries` (`admin/src/app/(shell)/enquiries/page.tsx`)
- **Permissions**: `enquiries.read`, `enquiries.manage`.
- **Backend Service**: `backend/src/services/admin/enquiries.ts` activating existing `Enquiry`, `EnquiryStatusHistory`, and `EnquiryNote` models.
- **Features**: Search by reference/name/email/subject, filter by status and category, status transitions with automatic `EnquiryStatusHistory` (`previousStatus`, `status`, `changedAt`), internal admin-only notes, `legalHold` toggle protecting records from 24-month privacy anonymization, and formula-safe CSV export (`/api/enquiries/export`, neutralizing leading `=`, `+`, `-`, `@`, `\t`, `\r` via `csvSafeCell`).
