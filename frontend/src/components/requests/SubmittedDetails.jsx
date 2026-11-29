import { isSafeLink } from '../../lib/links';
import { appCardClasses } from '../app/cardStyles';
import { focusRing } from '../landing/focusRing';

// Everything here was typed by a person. React shows {text} as plain text,
// never as HTML.
function SubmittedDetails({ request }) {
  // Object.entries turns { question: answer } into [question, answer] pairs.
  const answers = Object.entries(request.intakeAnswers ?? {});
  const links = request.referenceLinks ?? [];

  return (
    <section className={`${appCardClasses} p-6`}>
      <h2 className="text-xl font-bold text-navy-deep">What you sent us</h2>
      {/* pre-line keeps the line breaks. */}
      <p className="mt-3 break-words whitespace-pre-line text-ink">
        {request.description}
      </p>

      {links.length > 0 && (
        <>
          <h3 className="mt-5 font-semibold text-ink">Reference links</h3>
          <ul className="mt-2 flex flex-col gap-1">
            {links.map((link, index) => (
              <li key={index} className="break-all">
                {isSafeLink(link) ? (
                  // noopener: the new tab cannot control this one.
                  // noreferrer: the other site is not told where we came from.
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`rounded text-primary-deep hover:underline ${focusRing}`}
                  >
                    {link}
                  </a>
                ) : (
                  <span className="text-ink">{link}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {answers.length > 0 && (
        <>
          <h3 className="mt-5 font-semibold text-ink">Intake answers</h3>
          <dl className="mt-2 flex flex-col gap-2">
            {answers.map(([question, answer]) => (
              <div key={question}>
                <dt className="text-sm text-muted-strong">{question}</dt>
                {/* An answer can be a number or a list, so turn it into text. */}
                <dd className="break-words text-ink">
                  {typeof answer === 'string' ? answer : JSON.stringify(answer)}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

export default SubmittedDetails;
