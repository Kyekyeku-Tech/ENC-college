import type { Settings, Programme, State, Student, Payment } from "./types";
import {
  formatStudentIndex,
  studentEmailBase,
} from "../functions/student-identity.mjs";
export const defaultSettings: Settings = {
  id: "school",
  name: "Enc College",
  phone: "",
  whatsapp: "",
  email: "",
  address: "",
  hours: "",
  academicYear: String(new Date().getFullYear()),
  tagline: "Where success is assured",
  faqs: [
    {
      question: "What is WASSCE?",
      answer:
        "WASSCE is the West African Senior School Certificate Examination, taken at the end of senior high school. Enc College offers examination preparation and registration support.",
    },
    {
      question: "What is NOV/DEC?",
      answer:
        "NOV/DEC is the WASSCE for Private Candidates. It offers private candidates an opportunity to sit examinations or improve their results. Examination dates follow the current WAEC timetable.",
    },
    {
      question: "Who can register for NOV/DEC?",
      answer:
        "Private candidates and students who wish to improve their results can enquire. Our team will confirm eligibility and the current WAEC registration requirements.",
    },
    {
      question: "Do you offer Jan-Feb preparation?",
      answer:
        "Yes. We offer preparation and registration support for the January–February examination session. Contact us for the current timetable and registration requirements.",
    },
    {
      question: "Do you offer vacation classes?",
      answer:
        "Yes. Our Vacation Classes provide subject revision and focused learning support during school holidays. Contact us for the current schedule and fees.",
    },
    {
      question: "Can I register without attending classes?",
      answer:
        "Absolutely. Choose registration only if you need examination registration support without joining academy classes.",
    },
    {
      question: "Which documents do I need to register?",
      answer:
        "Contact the academy for the current document checklist. Requirements may include identification, passport photographs and previous examination details.",
    },
    {
      question: "Can I pay in instalments?",
      answer:
        "Instalment arrangements can be agreed with the academy. Every payment is recorded, and an official receipt can be issued for each instalment.",
    },
    {
      question: "How do I check my registration status?",
      answer:
        "Contact our team with your student ID. We can confirm your examination registration status and reference number.",
    },
    {
      question: "How will I receive my payment receipt?",
      answer:
        "Ask for a printed or PDF receipt. Academy staff can also share your payment details via WhatsApp or email.",
    },
    {
      question: "How can I contact the academy?",
      answer:
        "Send us an enquiry through this website, or use the contact details on our contact page when published by the academy.",
    },
  ],
};
export const defaultProgrammes: Programme[] = [
  {
    id: "janfeb",
    name: "Jan-Feb",
    description:
      "Prepare for the January–February examination session with focused subject support and registration assistance.",
    registrationFee: 0,
    classFee: 0,
    duration: "January–February session",
    deadline: "",
    subjects: [
      "English Language",
      "Core Mathematics",
      "Integrated Science",
      "Social Studies",
      "Biology",
      "Chemistry",
      "Physics",
    ],
    color: "gold",
    active: true,
    year: defaultSettings.academicYear,
  },
  {
    id: "wassce",
    name: "WASSCE",
    description:
      "Build a strong foundation for your next chapter with examination preparation and registration for final-year students.",
    registrationFee: 1200,
    classFee: 1800,
    duration: "Academic year",
    deadline: "",
    subjects: [
      "English Language",
      "Core Mathematics",
      "Integrated Science",
      "Social Studies",
      "Elective Mathematics",
      "Biology",
      "Chemistry",
      "Physics",
    ],
    color: "blue",
    active: true,
    year: defaultSettings.academicYear,
  },
  {
    id: "novdec",
    name: "NOVDEC",
    description:
      "A fresh opportunity to reach your goals. Focused preparation and examination registration for private candidates.",
    registrationFee: 1400,
    classFee: 1200,
    duration: "6 months",
    deadline: "",
    subjects: [
      "English Language",
      "Core Mathematics",
      "Integrated Science",
      "Social Studies",
      "Economics",
      "Business Management",
      "Financial Accounting",
    ],
    color: "purple",
    active: true,
    year: defaultSettings.academicYear,
  },
  {
    id: "vacation",
    name: "Vacation Classes",
    description:
      "Make the most of school holidays with subject revision, focused teaching and support for the next term.",
    registrationFee: 0,
    classFee: 0,
    duration: "School holidays",
    deadline: "",
    subjects: [
      "English Language",
      "Core Mathematics",
      "Integrated Science",
      "Biology",
      "Chemistry",
      "Physics",
    ],
    color: "green",
    active: true,
    year: defaultSettings.academicYear,
  },
];
export const isClassOnlyProgramme = (programme?: Pick<Programme, "id">) =>
  programme?.id === "vacation" || programme?.id === "remedial";
export function sortProgrammes(programmes: Programme[]): Programme[] {
  const order = (id: string) => {
    const index = defaultProgrammes.findIndex((p) => p.id === id);
    return index < 0 ? defaultProgrammes.length : index;
  };
  return [...programmes].sort((a, b) => order(a.id) - order(b.id));
}
export function updateCourseCatalogue(programmes: Programme[]): Programme[] {
  const current = defaultProgrammes.map((programme) => {
    const saved = programmes.find((p) => p.id === programme.id);
    if (!saved) return structuredClone(programme);
    return saved.id === "novdec" && saved.name === "NOV/DEC"
      ? { ...saved, name: programme.name }
      : saved;
  });
  return [
    ...current,
    ...programmes
      .filter((p) => !defaultProgrammes.some((course) => course.id === p.id))
      .map((p) => (p.id === "remedial" ? { ...p, active: false } : p)),
  ];
}
export const blankState = (): State => ({
  students: [],
  payments: [],
  otherPayments: [],
  programmes: structuredClone(defaultProgrammes),
  classes: [],
  enquiries: [],
  activities: [],
  settings: structuredClone(defaultSettings),
  users: [],
  permissions: [],
});
export function makeDemo(): State {
  const state = blankState();
  const now = new Date();
  const names = [
    ["Kwame", "Asante"],
    ["Ama", "Owusu"],
    ["Kofi", "Mensah"],
    ["Akosua", "Boateng"],
    ["Yaw", "Agyemang"],
    ["Abena", "Osei"],
    ["Nana", "Acheampong"],
    ["Afia", "Adjei"],
    ["Kweku", "Addo"],
    ["Esi", "Bonsu"],
    ["Kojo", "Ansah"],
    ["Adwoa", "Frimpong"],
    ["Yaw", "Opoku"],
    ["Akua", "Darko"],
    ["Kwaku", "Appiah"],
    ["Efua", "Amoah"],
    ["Kwabena", "Sarpong"],
    ["Maame", "Yeboah"],
    ["Kofi", "Ofori"],
    ["Abena", "Aidoo"],
    ["Nana", "Nyarko"],
    ["Akosua", "Amankwah"],
    ["Kojo", "Dapaah"],
    ["Esi", "Quartey"],
  ];
  names.forEach(([firstName, lastName], i) => {
    const p = state.programmes[i % state.programmes.length],
      attending = isClassOnlyProgramme(p) || i % 4 !== 1,
      totalFees = p.registrationFee + (attending ? p.classFee : 0);
    const date = new Date(now);
    date.setDate(now.getDate() - (23 - i) * 3);
    const id = `ENC-${now.getFullYear()}-${String(i + 1).padStart(4, "0")}`;
    const paid =
      i % 6 === 0
        ? 0
        : i % 3 === 0
          ? totalFees
          : i % 3 === 1
            ? Math.round(totalFees * 0.6)
            : Math.round(totalFees * 0.4);
    const s: Student = {
      id,
      firstName,
      middleName: "",
      lastName,
      gender: i % 2 ? "Female" : "Male",
      dob: `200${i % 5}-0${(i % 9) + 1}-15`,
      phone: `+233 24 ${String(6100000 + i * 137).slice(0, 3)} ${String(6100000 + i * 137).slice(3)}`,
      whatsapp: "",
      email: studentEmailBase(firstName, lastName),
      indexNumber: formatStudentIndex(now.getUTCFullYear(), i + 1),
      contactEmail: "",
      address: "Accra, Ghana",
      guardianName: `${i % 2 ? "Mrs." : "Mr."} ${lastName}`,
      guardianPhone: "+233 20 000 0000",
      programme: p.id,
      year: String(now.getFullYear()),
      registrationStatus: isClassOnlyProgramme(p)
        ? "Not registered"
        : i % 5 === 0
          ? "Pending"
          : "Registered",
      attending,
      classType: "Morning",
      subjects: ["English Language", "Core Mathematics", "Integrated Science"],
      registrationReference:
        isClassOnlyProgramme(p) || i % 5 === 0
          ? ""
          : `REG-${now.getFullYear()}-${1040 + i}`,
      previousExam: "",
      totalFees,
      registrationFee: p.registrationFee,
      classFee: attending ? p.classFee : 0,
      discount: 0,
      netFees: totalFees,
      paid,
      balance: totalFees - paid,
      paymentStatus:
        paid === 0
          ? "Unpaid"
          : paid === totalFees
            ? "Fully paid"
            : "Partially paid",
      createdAt: date.toISOString(),
      notes: "",
    };
    state.students.push(s);
    if (paid) {
      const paymentDate = new Date(date);
      paymentDate.setDate(date.getDate() + 1);
      state.payments.push({
        id: `PAY-${now.getFullYear()}-${String(i + 1).padStart(4, "0")}`,
        studentId: id,
        amount: paid,
        method: ["Mobile Money", "Cash", "Bank Transfer"][i % 3],
        reference: `ENC-TXN-${1030 + i}`,
        date: paymentDate.toISOString().slice(0, 10),
        notes: "Programme fee payment",
        receivedBy: "Abena Mensah",
        createdAt: paymentDate.toISOString(),
        previousPaid: 0,
        balanceAfter: totalFees - paid,
        netFees: totalFees,
        totalFees,
        discount: 0,
        receiptNumber: `RCT-${now.getFullYear()}-${String(i + 1).padStart(4, "0")}`,
        receiptStatus: i % 4 === 0 ? "Not sent" : "Sent",
        sentAt: i % 4 === 0 ? null : paymentDate.toISOString(),
        voided: false,
        studentSnapshot: {
          name: `${firstName} ${lastName}`,
          indexNumber: s.indexNumber,
          programme: p.id,
          year: String(now.getFullYear()),
          phone: s.phone,
          email: "",
        },
      });
    }
    state.activities.push({
      id: crypto.randomUUID(),
      action: paid ? "Payment received" : "Student added",
      detail: paid
        ? `${firstName} ${lastName} · GH₵ ${paid.toFixed(2)} payment`
        : `${firstName} ${lastName} joined ${p.name}`,
      studentId: id,
      by: "Abena Mensah",
      at: date.toISOString(),
    });
  });
  state.classes = [
    {
      id: "class-maths",
      name: "Core Mathematics",
      subject: "Core Mathematics",
      teacher: "Mr. Emmanuel Osei",
      schedule: "Mon & Wed · 8:00 – 10:00 AM",
      capacity: 30,
      color: "blue",
    },
    {
      id: "class-english",
      name: "English Language",
      subject: "English Language",
      teacher: "Ms. Akua Darko",
      schedule: "Tue & Thu · 10:00 AM – 12:00 PM",
      capacity: 25,
      color: "purple",
    },
    {
      id: "class-science",
      name: "Integrated Science",
      subject: "Integrated Science",
      teacher: "Mr. Daniel Mensah",
      schedule: "Wed & Fri · 1:00 – 3:00 PM",
      capacity: 30,
      color: "green",
    },
  ].map((c, index) => ({
    ...c,
    studentIds: state.students
      .filter((s) => s.attending)
      .filter((_, i) => i % 3 !== index)
      .map((s) => s.id),
    status: "Active",
    startDate: now.toISOString().slice(0, 10),
    endDate: "",
    attendance: {},
  }));
  state.enquiries = [
    ["Samuel Tetteh", "wassce", "New"],
    ["Priscilla Aboagye", "novdec", "New"],
    ["Emmanuel Baah", "vacation", "Contacted"],
    ["Grace Asiedu", "novdec", "Follow-up required"],
    ["Daniel Nartey", "janfeb", "Interested"],
  ].map(([name, programme, status], i) => ({
    id: `ENQ-${now.getFullYear()}-${String(i + 1).padStart(4, "0")}`,
    name,
    phone: `+233 24 000 000${i}`,
    whatsapp: "",
    email: "",
    programme,
    year: String(now.getFullYear()),
    attending: true,
    message: [
      "I would like to learn about registration and the subjects available.",
      "Can I register for NOVDEC and pay in instalments?",
      "I am interested in joining your vacation classes.",
    ][i % 3],
    source: "Website",
    status,
    notes: "",
    followUpDate: "",
    createdAt: new Date(now.getTime() - i * 86400000).toISOString(),
  }));
  state.users = [
    {
      id: "demo-admin",
      name: "Abena Mensah",
      email: "demo@enc.local",
      role: "Super Admin",
      active: true,
    },
  ];
  state.permissions = [
    "students",
    "payments",
    "receipts",
    "programmes",
    "classes",
    "enquiries",
    "reports",
    "staff",
    "settings",
  ];
  state.settings.demo = true;
  return state;
}
