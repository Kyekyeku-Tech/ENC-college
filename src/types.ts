export interface Student {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  gender: string;
  dob: string;
  phone: string;
  whatsapp: string;
  email: string;
  contactEmail?: string;
  address: string;
  guardianName: string;
  guardianPhone: string;
  programme: string;
  year: string;
  registrationStatus: string;
  attending: boolean;
  classType: string;
  subjects: string[];
  registrationReference: string;
  previousExam: string;
  totalFees: number;
  registrationFee: number;
  classFee: number;
  discount: number;
  netFees: number;
  paid: number;
  balance: number;
  paymentStatus: string;
  createdAt: string;
  notes: string;
  portalRegistrationStatus?: "Submitted" | "Approved";
  portalRegisteredAt?: string;
  indexNumber?: string;
  accountUid?: string;
}
export interface Payment {
  id: string;
  studentId: string;
  amount: number;
  method: string;
  reference: string;
  date: string;
  notes: string;
  receivedBy: string;
  createdAt: string;
  previousPaid: number;
  balanceAfter: number;
  netFees: number;
  totalFees: number;
  discount: number;
  receiptNumber: string;
  receiptStatus: string;
  sentAt: string | null;
  voided: boolean;
  voidReason?: string;
  voidedBy?: string;
  studentSnapshot: {
    name: string;
    indexNumber?: string;
    programme: string;
    year: string;
    phone: string;
    email: string;
  };
}
export interface OtherPayment {
  id: string;
  amount: number;
  payerName: string;
  payerPhone: string;
  payerEmail: string;
  purpose: string;
  method: string;
  reference: string;
  date: string;
  receivedBy: string;
  createdAt: string;
  receiptNumber: string;
  receiptStatus: string;
  sentAt: string | null;
}
export interface Programme {
  id: string;
  name: string;
  description: string;
  registrationFee: number;
  classFee: number;
  duration: string;
  deadline: string;
  subjects: string[];
  color: string;
  active: boolean;
  year: string;
}
export interface SchoolClass {
  id: string;
  name: string;
  programmeId?: string;
  subject: string;
  teacher: string;
  schedule: string;
  weeklySchedule?: {
    day: string;
    subject: string;
    time: string;
    teacher?: string;
  }[];
  capacity: number;
  color: string;
  studentIds: string[];
  status: string;
  startDate: string;
  endDate: string;
  attendance: Record<string, Record<string, string>>;
}
export interface Enquiry {
  id: string;
  name: string;
  phone: string;
  whatsapp: string;
  email: string;
  programme: string;
  year: string;
  attending: boolean;
  message: string;
  source: string;
  status: string;
  notes: string;
  followUpDate: string;
  createdAt: string;
  studentId?: string;
}
export interface Activity {
  id: string;
  action: string;
  detail: string;
  studentId?: string;
  by: string;
  at: string;
}
export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  studentId?: string;
  staffId?: string;
}
export interface Settings {
  id: string;
  name: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  academicYear: string;
  tagline: string;
  faqs: { question: string; answer: string }[];
  demo?: boolean;
}
export interface State {
  students: Student[];
  payments: Payment[];
  otherPayments: OtherPayment[];
  programmes: Programme[];
  classes: SchoolClass[];
  enquiries: Enquiry[];
  activities: Activity[];
  settings: Settings;
  users: User[];
  permissions: string[];
}
export interface PublicData {
  settings: Settings;
  programmes: Programme[];
  demoAvailable: boolean;
}
