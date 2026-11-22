import { ArrowUpRight } from "lucide-react";
import { Button } from "../components";
import { navigate } from "../lib";
import "../campus.css";

export default function CampusSection() {
  return (
    <section className="campus-section" aria-labelledby="campus-heading">
      <div className="campus-inner">
        <figure className="campus-main-photo">
          <img
            src="/students3.jpg"
            alt="Students in a classroom reading books and sharing study materials."
            width={735}
            height={490}
            loading="lazy"
            decoding="async"
          />
          <figcaption className="campus-photo-caption">
            <span className="campus-caption-eyebrow">LEARNING, TOGETHER</span>
            <strong>Shared focus. Fresh ambition.</strong>
            <span>Small moments that make the journey meaningful.</span>
          </figcaption>
        </figure>

        <div className="campus-copy">
          <p className="campus-eyebrow">CAMPUS MOMENTS</p>
          <h2 id="campus-heading">
            Good company.
            <br />
            <span>Great possibilities.</span>
          </h2>
          <p className="campus-intro">
            From the first question to your next examination, having the right
            support makes a difference. Find space to focus, share ideas and
            take the next step in your education.
          </p>

          <div className="campus-detail">
            <figure className="campus-portrait">
              <img
                src="/students1.jpg"
                alt="A smiling student in a school corridor, wearing a uniform and carrying a backpack."
                width={235}
                height={351}
                loading="lazy"
                decoding="async"
              />
            </figure>
            <div className="campus-detail-copy">
              <h3>Room to grow.</h3>
              <p>
                Every journey starts with a conversation. Tell us where you want
                to go and explore the programme that fits your goals.
              </p>
            </div>
          </div>

          <Button
            className="campus-about-button"
            onClick={() => navigate("/about")}
          >
            Get to know the academy
            <ArrowUpRight size={17} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  );
}
