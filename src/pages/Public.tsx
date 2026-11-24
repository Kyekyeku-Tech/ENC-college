import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  GraduationCap,
  BookOpen,
  ClipboardCheck,
  Users,
  HeartHandshake,
  Phone,
  Mail,
  MapPin,
  Clock3,
  MessageCircle,
  ChevronDown,
  Plus,
  Minus,
  Menu,
  X,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Send,
} from "lucide-react";
import {
  Logo,
  Button,
  Field,
  Input,
  Select,
  FormError,
  useFormAction,
} from "../components";
import { api, navigate, whatsappUrl } from "../lib";
import {
  defaultSettings,
  defaultProgrammes,
  isClassOnlyProgramme,
} from "../defaults";
import type { PublicData } from "../types";
import CampusSection from "./CampusSection";
export default function PublicSite({
  path,
  notify,
}: {
  path: string;
  notify: (t: string, e?: boolean) => void;
}) {
  const [data, setData] = useState<PublicData>({
      settings: defaultSettings,
      programmes: defaultProgrammes,
      demoAvailable: true,
    }),
    [mobile, setMobile] = useState(false);
  useEffect(() => {
    let active = true;
    api<PublicData>("/public").then((d) => {
      if (active) setData(d);
    });
    return () => {
      active = false;
    };
  }, [path]);
  const school = data.settings;
  const nav = (p: string) => {
    navigate(p);
    setMobile(false);
  };
  const isHome = path === "/";
  return (
    <div className="public-site">
      <div className="public-announcement">
        <span className="status-dot" />
        Admissions open · Jan-Feb · WASSCE · NOVDEC · Vacation Classes
        <span className="announcement-divider">|</span>
        <button onClick={() => nav("/enquire")}>
          Find your next step
          <ArrowRight size={13} />
        </button>
      </div>
      <header className="public-header">
        <button
          className="unstyled"
          aria-label="Enc College home"
          onClick={() => nav("/")}
        >
          <Logo />
        </button>
        <nav className={mobile ? "public-nav open" : "public-nav"}>
          {[
            ["Home", "/"],
            ["About us", "/about"],
            ["Programmes", "/programmes"],
            ["FAQs", "/faqs"],
            ["Contact", "/contact"],
          ].map(([label, to]) => (
            <button
              key={to}
              className={path === to ? "active" : ""}
              onClick={() => nav(to)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="public-header-actions">
          <Button variant="ghost" onClick={() => nav("/portal")}>
            Student portal
            <ArrowUpRight size={15} />
          </Button>
          <Button onClick={() => nav("/enquire")}>
            Enquire now
            <ArrowRight size={15} />
          </Button>
          <button
            className="mobile-only icon-btn"
            aria-label="Toggle navigation"
            onClick={() => setMobile(!mobile)}
          >
            {mobile ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>
      <main>
        {isHome ? (
          <>
            <section className="public-hero">
              <div className="hero-copy">
                <span className="public-eyebrow">
                  <span />
                  ENROLMENT OPEN · ADMISSIONS 2026/2027
                </span>
                <h1>
                  Shape your future.
                  <br />
                  <em>Own your success.</em>
                </h1>
                <p>
                  Expert guidance, focused preparation, and flexible learning
                  pathways designed to help you reach your next milestone with
                  confidence.
                </p>
                <div className="hero-actions">
                  <Button onClick={() => nav("/programmes")}>
                    Explore our programmes
                    <ArrowRight size={17} />
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => nav("/portal")}
                  >
                    Student portal
                    <ArrowUpRight size={17} />
                  </Button>
                  <Button variant="secondary" onClick={() => nav("/enquire")}>
                    Let’s talk
                    <ArrowUpRight size={17} />
                  </Button>
                </div>
                <div className="hero-trust">
                  <div className="trust-icon">
                    <GraduationCap size={21} />
                  </div>
                  <div>
                    <strong>Every student. Every possibility.</strong>
                    <span>
                      Focused preparation. Flexible registration. Personal
                      support.
                    </span>
                  </div>
                </div>
              </div>
              <div className="hero-image-wrap hero-campus">
                <div className="hero-photo">
                  <img
                    src="/students.jpg"
                    alt="A smiling student carrying her books and backpack in a school corridor"
                    width={736}
                    height={1097}
                    fetchPriority="high"
                    decoding="async"
                  />
                  <span className="image-pill">
                    <span />
                    LEARN. GROW. GO FURTHER.
                  </span>
                </div>
                <figure className="hero-study-photo">
                  <img
                    src="/students2.jpg"
                    alt="Three students working together on a science practical"
                    width={640}
                    height={464}
                    decoding="async"
                  />
                  <figcaption>
                    <BookOpen size={13} />
                    Learning, together.
                  </figcaption>
                </figure>
                <div className="hero-note">
                  <span>
                    <BookOpen size={21} />
                  </span>
                  <div>
                    <strong>A fresh start. A brighter future.</strong>
                    <small>Your goals are welcome here.</small>
                  </div>
                  <ArrowUpRight size={20} />
                </div>
                <div className="hero-decor hero-decor-one" />
                <div className="hero-decor hero-decor-two" />
              </div>
            </section>
            <div className="public-path-strip">
              {[
                [BookOpen, "Jan-Feb preparation"],
                [ClipboardCheck, "WASSCE preparation"],
                [GraduationCap, "NOVDEC registration"],
                [HeartHandshake, "Vacation Classes"],
              ].map(([Icon, label]) => {
                const C = Icon as typeof BookOpen;
                return (
                  <div key={String(label)}>
                    <C size={21} />
                    <span>{String(label)}</span>
                  </div>
                );
              })}
            </div>
            <ProgrammeSection data={data} />
            <section className="why-section">
              <div>
                <span className="public-eyebrow">MORE THAN AN EXAMINATION</span>
                <h2>
                  The right support.
                  <br />
                  At the right moment.
                </h2>
                <p>
                  Whether you’re preparing for your final exams or taking
                  another step towards your goals, you don’t have to do it
                  alone.
                </p>
                <Button variant="secondary" onClick={() => nav("/about")}>
                  Get to know Enc College
                  <ArrowUpRight size={16} />
                </Button>
              </div>
              <div className="why-grid">
                {[
                  [
                    BookOpen,
                    "Learning that makes sense",
                    "Focused subject preparation that helps you understand, practise and improve.",
                  ],
                  [
                    Users,
                    "Your journey, your choice",
                    "Join classes or choose examination registration only. Find the option that fits you.",
                  ],
                  [
                    WalletIcon,
                    "Flexible payment support",
                    "Discuss an instalment arrangement and receive a clear record of every payment.",
                  ],
                  [
                    HeartHandshake,
                    "People in your corner",
                    "A supportive team to answer questions and guide you through your next step.",
                  ],
                ].map(([Icon, title, desc]) => {
                  const C = Icon as typeof BookOpen;
                  return (
                    <div key={String(title)}>
                      <span>
                        <C size={23} />
                      </span>
                      <h3>{String(title)}</h3>
                      <p>{String(desc)}</p>
                    </div>
                  );
                })}
              </div>
            </section>
            <CampusSection />
            <HowItWorks />
            <FaqSection data={data} short />
            <PublicCta />
          </>
        ) : path === "/programmes" ? (
          <>
            <PublicPageIntro
              eyebrow="OUR PROGRAMMES"
              title="There’s a path for you."
              description="Explore registration and learning options that meet you where you are."
            />
            <ProgrammeSection data={data} detailed />
            <HowItWorks />
            <PublicCta />
          </>
        ) : path === "/enquire" ? (
          <EnquiryPage data={data} notify={notify} />
        ) : path === "/faqs" ? (
          <>
            <PublicPageIntro
              eyebrow="A LITTLE CLARITY"
              title="Good questions. Clear answers."
              description="Everything you need to take your next step with confidence."
            />
            <FaqSection data={data} />
            <PublicCta />
          </>
        ) : path === "/contact" ? (
          <Contact data={data} notify={notify} />
        ) : path === "/about" ? (
          <>
            <PublicPageIntro
              eyebrow="ABOUT Enc College"
              title="We believe in your next chapter."
              description="Education opens doors. The right support helps you walk through them."
            />
            <section className="public-about">
              <img
                src="/enc_hero_banner.png"
                alt="Students discussing their studies"
              />
              <div>
                <h2>
                  Every student deserves
                  <br />
                  the chance to go further.
                </h2>
                <p>
                  Enc College supports final-year students, private examination
                  candidates and students seeking to improve their academic
                  performance.
                </p>
                <p>
                  Our work brings together Jan-Feb, WASSCE and NOVDEC
                  preparation and registration, as well as Vacation Classes.
                  With flexible options for registration and classes, we help
                  you take the step that suits your goals.
                </p>
                <div className="about-values">
                  <span>
                    <CheckCircle2 size={18} />
                    Focused preparation
                  </span>
                  <span>
                    <CheckCircle2 size={18} />
                    Flexible pathways
                  </span>
                  <span>
                    <CheckCircle2 size={18} />
                    Personal support
                  </span>
                </div>
                <Button onClick={() => nav("/enquire")}>
                  Start a conversation
                  <ArrowRight size={16} />
                </Button>
              </div>
            </section>
            <HowItWorks />
            <PublicCta />
          </>
        ) : (
          <PublicPageIntro
            eyebrow="PAGE NOT FOUND"
            title="Let’s find your way back."
            description="Use the navigation above to explore the academy."
          />
        )}
      </main>
      <footer className="public-footer">
        <div className="public-footer-top">
          <div>
            <Logo light />
            <p>
              A little support.
              <br />A world of possibilities.
            </p>
          </div>
          <div>
            <h4>EXPLORE</h4>
            {[
              ["Our programmes", "/programmes"],
              ["About the academy", "/about"],
              ["How to register", "/enquire"],
              ["Frequently asked questions", "/faqs"],
            ].map(([label, to]) => (
              <button key={to} onClick={() => nav(to)}>
                {label}
              </button>
            ))}
          </div>
          <div>
            <h4>STAY CONNECTED</h4>
            {school.phone ? (
              <a href={"tel:" + school.phone}>
                <Phone size={14} />
                {school.phone}
              </a>
            ) : (
              <button onClick={() => nav("/contact")}>
                Contact the academy
              </button>
            )}
            {school.email && (
              <a href={"mailto:" + school.email}>
                <Mail size={14} />
                {school.email}
              </a>
            )}
            {school.address && (
              <span>
                <MapPin size={14} />
                {school.address}
              </span>
            )}
            <button onClick={() => nav("/enquire")}>
              Send an enquiry
              <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="footer-portal">
            <h4>YOUR ENC PORTAL</h4>
            <p>
              Your journey, organised.
              <br />
              Sign in to stay connected.
            </p>
            <Button variant="secondary" onClick={() => nav("/portal")}>
              Student sign-in
              <ArrowUpRight size={15} />
            </Button>
            <button className="staff-login-link" onClick={() => nav("/admin")}>
              Staff sign-in
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
        <div className="public-footer-bottom">
          <span>
            © {new Date().getFullYear()} {school.name}. All rights reserved.
          </span>
          <span>Where success is assured</span>
        </div>
      </footer>
      {school.whatsapp ? (
        <a
          className="floating-contact"
          href={whatsappUrl(
            school.whatsapp,
            `Hello ${school.name}, I would like to enquire about your programmes.`,
          )}
          aria-label="Contact Enc College on WhatsApp"
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle size={25} />
        </a>
      ) : (
        <button
          className="floating-contact"
          aria-label="Contact Enc College"
          onClick={() => nav("/contact")}
        >
          <MessageCircle size={25} />
        </button>
      )}
    </div>
  );
}
function WalletIcon(props: { size?: number }) {
  return <ShieldCheck {...props} />;
}
function PublicPageIntro({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <section className="public-page-intro">
      <span className="public-eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </section>
  );
}
function ProgrammeSection({
  data,
  detailed = false,
}: {
  data: PublicData;
  detailed?: boolean;
}) {
  return (
    <section className="public-programmes">
      <div className="public-section-heading">
        <div>
          <span className="public-eyebrow">YOUR GOALS. YOUR PATHWAY.</span>
          <h2>A programme for your next step.</h2>
        </div>
        <p>
          Prepare with purpose. Register with confidence.
          <br />
          Find the support that’s right for you.
        </p>
      </div>
      <div className="public-programme-grid">
        {data.programmes
          .filter((p) => p.active && p.id !== "remedial")
          .map((p, i) => (
            <article
              className={`public-programme-card public-programme-${p.color}`}
              key={p.id}
            >
              <div className="programme-card-image">
                <img
                  src={
                    p.id === "vacation"
                      ? "/students2.jpg"
                      : p.id === "janfeb"
                        ? "/students1.jpg"
                        : p.id === "wassce"
                          ? "/students3.jpg"
                          : "/enc_hero_banner.png"
                  }
                  alt={`${p.name} learning programme`}
                  loading="lazy"
                  decoding="async"
                />
                <div className={`programme-large-icon ${p.color}`}>
                  <GraduationCap size={28} />
                </div>
              </div>
              <span className="programme-number">0{i + 1}</span>
              <h3>{p.name}</h3>
              <p>{p.description}</p>
              <div className="public-programme-features">
                {(isClassOnlyProgramme(p)
                  ? [
                      "Focused subject support",
                      "Build confidence & improve results",
                      "Supportive learning environment",
                    ]
                  : [
                      "Examination registration support",
                      "Preparation classes available",
                      "Registration-only option",
                    ]
                ).map((x) => (
                  <span key={x}>
                    <Check size={15} />
                    {x}
                  </span>
                ))}
              </div>
              {detailed && (
                <>
                  <h4>Subjects offered</h4>
                  <div className="subject-tags">
                    {p.subjects.map((s) => (
                      <span key={s}>{s}</span>
                    ))}
                  </div>
                  <p className="programme-eligibility">
                    {p.id === "janfeb"
                      ? "For candidates preparing for the January–February examination session."
                      : p.id === "wassce"
                        ? "For final-year students preparing for WASSCE."
                        : p.id === "novdec"
                          ? "For private candidates and students looking to improve their results."
                          : "For students seeking subject revision and learning support during school holidays."}{" "}
                    Contact the academy for eligibility, current fees and
                    registration requirements.
                  </p>
                </>
              )}
              <button onClick={() => navigate("/enquire?programme=" + p.id)}>
                Enquire about {p.name}
                <ArrowUpRight size={18} />
              </button>
            </article>
          ))}
      </div>
    </section>
  );
}
function HowItWorks() {
  return (
    <section className="how-section">
      <span className="public-eyebrow">A SIMPLE START</span>
      <h2>Your next step, made easy.</h2>
      <div className="how-grid">
        {[
          [
            "01",
            "Let’s have a conversation",
            "Tell us about your goals, your subjects and the support you need.",
          ],
          [
            "02",
            "Choose your pathway",
            "Select your programme and decide whether to join academy classes.",
          ],
          [
            "03",
            "Get ready to move forward",
            "Complete your registration with our team and start your next chapter.",
          ],
        ].map(([n, t, d]) => (
          <div key={n}>
            <span>{n}</span>
            <h3>{t}</h3>
            <p>{d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
function FaqSection({
  data,
  short = false,
}: {
  data: PublicData;
  short?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(0);
  const faqs = short
    ? data.settings.faqs.filter((_, i) => [1, 3, 4, 6].includes(i))
    : data.settings.faqs;
  return (
    <section className="public-faq">
      <div>
        <span className="public-eyebrow">LET’S CLEAR THINGS UP</span>
        <h2>
          A few things
          <br />
          you might be wondering.
        </h2>
        <p>
          Have another question?
          <br />
          Our team is here to help.
        </p>
        <Button variant="secondary" onClick={() => navigate("/enquire")}>
          Ask us a question
          <ArrowUpRight size={16} />
        </Button>
      </div>
      <div className="faq-accordion">
        {faqs.map((f, i) => (
          <div
            className={`faq-item ${open === i ? "open" : ""}`}
            key={f.question}
          >
            <button
              aria-expanded={open === i}
              aria-controls={`faq-answer-${i}`}
              onClick={() => setOpen(open === i ? null : i)}
            >
              <strong>{f.question}</strong>
              {open === i ? <Minus size={19} /> : <Plus size={19} />}
            </button>
            {open === i && <p id={`faq-answer-${i}`}>{f.answer}</p>}
          </div>
        ))}
        {short && (
          <button className="text-link" onClick={() => navigate("/faqs")}>
            View all FAQs
            <ArrowRight size={15} />
          </button>
        )}
      </div>
    </section>
  );
}
function PublicCta() {
  return (
    <section className="public-cta">
      <div>
        <span className="public-eyebrow">YOUR FUTURE IS CALLING</span>
        <h2>Let’s take the next step. Together.</h2>
        <p>Tell us where you want to go. We’ll help you find your way.</p>
      </div>
      <Button onClick={() => navigate("/enquire")}>
        Start your enquiry
        <ArrowRight size={18} />
      </Button>
      <div className="cta-circle" />
    </section>
  );
}
function EnquiryPage({
  data,
  notify,
}: {
  data: PublicData;
  notify: (t: string, e?: boolean) => void;
}) {
  const params = new URLSearchParams(window.location.search),
    [f, setF] = useState({
      name: "",
      phone: "",
      whatsapp: "",
      email: "",
      programme: params.get("programme") || data.programmes[0]?.id || "wassce",
      year: data.settings.academicYear,
      attending: true,
      message: "",
      source: "Website",
    }),
    [reference, setReference] = useState(""),
    [honeypot, setHoneypot] = useState(""),
    action = useFormAction();
  const update = (k: string, v: unknown) => setF((f) => ({ ...f, [k]: v }));
  return (
    <>
      <section className="public-enquiry-layout">
        <aside>
          <span className="enquiry-side-icon">
            <HeartHandshake size={35} />
          </span>
          <h2>
            You bring the ambition.
            <br />
            We bring the support.
          </h2>
          <p>
            Whether you have a clear plan or a few questions, we’re ready to
            help.
          </p>
          {[
            [
              "Choose your programme",
              "Jan-Feb, WASSCE, NOVDEC or Vacation Classes.",
            ],
            [
              "Tell us what you need",
              "Registration only, classes, or a little guidance.",
            ],
            [
              "Hear from our team",
              "We’ll follow up using your contact details.",
            ],
          ].map(([t, d], i) => (
            <div className="enquiry-side-step" key={t}>
              <span>{i + 1}</span>
              <div>
                <strong>{t}</strong>
                <p>{d}</p>
              </div>
            </div>
          ))}
          <div className="enquiry-reassurance">
            <ShieldCheck size={20} />
            <span>
              Your details are used to respond to your enquiry and support your
              registration.
            </span>
          </div>
        </aside>
        <div className="card public-enquiry-form">
          {reference ? (
            <div className="enquiry-success">
              <span>
                <CheckCircle2 size={45} />
              </span>
              <div className="public-eyebrow">A GREAT FIRST STEP</div>
              <h2>We’ve received your enquiry.</h2>
              <p>
                Thank you, {f.name.split(" ")[0]}. Our team will follow up using
                your contact details.
              </p>
              <div className="enquiry-reference">
                <small>YOUR ENQUIRY REFERENCE</small>
                <strong>{reference}</strong>
              </div>
              <p className="small-copy">
                Keep this reference for any follow-up with the academy.
              </p>
              <Button onClick={() => navigate("/")}>
                Back to home
                <ArrowRight size={16} />
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (honeypot) return;
                action.run(async () => {
                  const response = await api("/enquiries", f);
                  setReference(response.id);
                  notify("Enquiry submitted successfully.");
                });
              }}
            >
              <div className="enquiry-form-header">
                <img
                  className="enquiry-form-logo"
                  src="/enquire.jpg"
                  alt="Enquiry"
                  width={760}
                  height={296}
                  decoding="async"
                />
                <div>
                  <h1 className="enquiry-form-title">Student enquiry</h1>
                  <p className="small-copy">
                    Fields marked with * help us get back to you.
                  </p>
                </div>
              </div>
              <div className="form-grid">
                <Field label="Full name" required className="span-2">
                  <Input
                    required
                    autoComplete="name"
                    value={f.name}
                    onChange={(e) => update("name", e.target.value)}
                    placeholder="Your full name"
                    maxLength={150}
                  />
                </Field>
                <Field label="Phone number" required>
                  <Input
                    required
                    type="tel"
                    autoComplete="tel"
                    value={f.phone}
                    onChange={(e) => update("phone", e.target.value)}
                    placeholder="+233 24 XXX XXXX"
                    maxLength={30}
                  />
                </Field>
                <Field label="WhatsApp number">
                  <Input
                    type="tel"
                    value={f.whatsapp}
                    onChange={(e) => update("whatsapp", e.target.value)}
                    placeholder="If different from phone"
                    maxLength={30}
                  />
                </Field>
                <Field label="Email address" className="span-2">
                  <Input
                    type="email"
                    autoComplete="email"
                    value={f.email}
                    onChange={(e) => update("email", e.target.value)}
                    placeholder="you@example.com"
                    maxLength={200}
                  />
                </Field>
                <Field label="Programme interested in" required>
                  <Select
                    value={f.programme}
                    onChange={(e) =>
                      setF((f) => ({
                        ...f,
                        programme: e.target.value,
                        attending: true,
                      }))
                    }
                  >
                    {data.programmes
                      .filter((p) => p.active && p.id !== "remedial")
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field label="Academic year" required>
                  <Input
                    required
                    type="number"
                    min="2020"
                    max="2100"
                    value={f.year}
                    onChange={(e) => update("year", e.target.value)}
                  />
                </Field>
                <Field
                  label="Would you like to attend classes?"
                  className="span-2"
                >
                  <Select
                    value={f.attending ? "yes" : "no"}
                    disabled={isClassOnlyProgramme(
                      data.programmes.find((p) => p.id === f.programme),
                    )}
                    onChange={(e) =>
                      update("attending", e.target.value === "yes")
                    }
                  >
                    <option value="yes">Yes, I’m interested in classes</option>
                    {!isClassOnlyProgramme(
                      data.programmes.find((p) => p.id === f.programme),
                    ) && <option value="no">Registration only, please</option>}
                  </Select>
                </Field>
                <Field label="How did you hear about us?" className="span-2">
                  <Select
                    value={f.source}
                    onChange={(e) => update("source", e.target.value)}
                  >
                    <option>Website</option>
                    <option>Friend or family</option>
                    <option>Social media</option>
                    <option>School referral</option>
                    <option>Other</option>
                  </Select>
                </Field>
                <Field
                  label="Anything you’d like us to know?"
                  className="span-2"
                >
                  <textarea
                    className="input"
                    rows={4}
                    value={f.message}
                    onChange={(e) => update("message", e.target.value)}
                    placeholder="Your subjects, questions or academic goals…"
                    maxLength={3000}
                  />
                </Field>
              </div>
              <input
                className="honeypot"
                tabIndex={-1}
                aria-hidden="true"
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
              <FormError error={action.error} />
              <Button type="submit" loading={action.loading}>
                Submit your enquiry
                <Send size={17} />
              </Button>
              <p className="enquiry-form-note">
                Submitting an enquiry doesn’t register you for an examination.
                Our team will guide you through registration.
              </p>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
function Contact({
  data,
  notify,
}: {
  data: PublicData;
  notify: (t: string, e?: boolean) => void;
}) {
  const s = data.settings;
  return (
    <>
      <PublicPageIntro
        eyebrow="WE’RE HERE TO HELP"
        title="A good conversation starts here."
        description="Have a question about registration, classes or fees? Let’s talk."
      />
      <section className="contact-layout">
        <div className="contact-details">
          {[
            [
              Phone,
              "Call the academy",
              s.phone,
              s.phone ? "tel:" + s.phone : "",
            ],
            [
              MessageCircle,
              "Chat on WhatsApp",
              s.whatsapp,
              s.whatsapp
                ? whatsappUrl(s.whatsapp, `Hello ${s.name}, I have an enquiry.`)
                : "",
            ],
            [
              Mail,
              "Send an email",
              s.email,
              s.email ? "mailto:" + s.email : "",
            ],
            [
              MapPin,
              "Visit the academy",
              s.address,
              s.address
                ? "https://www.google.com/maps/search/?api=1&query=" +
                  encodeURIComponent(s.address)
                : "",
            ],
            [Clock3, "Opening hours", s.hours, ""],
          ].map(([Icon, title, value, href]) => {
            const C = Icon as typeof Phone;
            return (
              <div className="card contact-card" key={String(title)}>
                <span>
                  <C size={23} />
                </span>
                <div>
                  <h3>{String(title)}</h3>
                  {href ? (
                    <a href={String(href)}>
                      {String(value)}
                      <ArrowUpRight size={14} />
                    </a>
                  ) : (
                    <p>
                      {value
                        ? String(value)
                        : "Details will be published by the academy."}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="contact-note">
          <GraduationCap size={44} />
          <h2>
            Not sure where
            <br />
            to start?
          </h2>
          <p>
            Send us an enquiry and tell us about your goals. Our team will help
            you explore your options.
          </p>
          <Button onClick={() => navigate("/enquire")}>
            Send an enquiry
            <ArrowRight size={17} />
          </Button>
          <p className="small-copy">
            For registration status or payment questions, include your student
            ID when contacting the academy.
          </p>
        </div>
      </section>
      {s.address && (
        <section className="public-map">
          <iframe
            title="Enc College location"
            loading="lazy"
            src={`https://maps.google.com/maps?q=${encodeURIComponent(s.address)}&output=embed`}
            referrerPolicy="no-referrer-when-downgrade"
          />
        </section>
      )}
      <FaqSection data={data} short />
    </>
  );
}
