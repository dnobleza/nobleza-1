import { appCardClasses } from '../app/cardStyles';
import { focusRing } from '../landing/focusRing';

// Everything here was typed by a client. React shows it as plain text, never
// as HTML.
function RequestDetails({ request }) {
  const answers = Object.entries(request.intakeAnswers);

  return (
    <section className={`${appCardClasses} p-6`}>
      <h2 className="text-xl font-bold text-navy-deep">Project details</h2>
      {/* pre-line keeps the client's line breaks. */}
      <p className="mt-3 break-words whitespace-pre-line text-ink">
        {request.description}
      </p>

      {request.referenceLinks.length > 0 && (
        <>
          <h3 className="mt-5 font-semibold text-ink">Reference links</h3>
          <ul className="mt-2 flex flex-col gap-1">
            {request.referenceLinks.map((link, index) => (
              <li key={index} className="break-all">
                {/* noreferrer: the other site is not told where we came from. */}
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className={`rounded text-primary-deep hover:underline ${focusRing}`}
                >
                  {link}
                </a>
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
                {/* An answer can be a list or an object, so turn it into text. */}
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

export default RequestDetails;
