import { STREAMS, SUBJECTS, VOCATIONAL_NOTE, type SubjectInfo } from "@/lib/subjects";

function SubjectDetails({ subjectKey }: { subjectKey: string }) {
  const subject: SubjectInfo = SUBJECTS[subjectKey];
  if (!subject) return null;

  return (
    <details className="subject-details">
      <summary>{subject.name}</summary>
      <div className="subject-details-body">
        <p><b>Anachosoma:</b> {subject.anasoma}<br /><b>Uwezo anaojengewa:</b> {subject.uwezo}</p>
        <p lang="en">
          <b>What is studied:</b> {subject.studies}<br />
          <b>Skills developed:</b> {subject.skills}
        </p>
      </div>
    </details>
  );
}

function VocationalNote() {
  return (
    <div className="subject-vocational-note">
      <p><b>Masomo ya fani:</b> {VOCATIONAL_NOTE.sw.replace(/^Masomo ya fani:\s*/, "")}</p>
      <p lang="en"><b>Vocational subjects:</b> {VOCATIONAL_NOTE.en.replace(/^Vocational subjects:\s*/, "")}</p>
    </div>
  );
}

export default function SubjectCatalog({ variant = "landing" }: { variant?: "landing" | "page" }) {
  if (variant === "page") {
    return (
      <div className="subject-catalog-page">
        <div className="subject-note"><VocationalNote /></div>
        {STREAMS.map((stream, index) => (
          <section key={stream.title} className="subject-stream-section">
            <h2>{stream.title}</h2>
            {stream.groups.map((group) => (
              <div key={group.title} className="subject-group-block">
                <h3>{group.title}</h3>
                <div className="subject-details-list">
                  {group.keys.map((key) => <SubjectDetails key={key} subjectKey={key} />)}
                </div>
              </div>
            ))}
            {index === 0 ? <hr className="subject-stream-divider" /> : null}
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="subject-catalog-landing">
      <div className="streams">
        {STREAMS.map((stream, index) => (
          <div key={stream.title} className="stream-card">
            <div className={`stream-header ${index === 0 ? "general" : "technical"}`}>
              <h3>{stream.title}</h3>
            </div>
            <div className="stream-body">
              {stream.groups.map((group) => (
                <div key={group.title} className="subject-group">
                  <h4>{group.title}</h4>
                  <ul>
                    {group.keys.map((key) => (
                      <li key={key}><SubjectDetails subjectKey={key} /></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="subject-note"><VocationalNote /></div>
    </div>
  );
}
