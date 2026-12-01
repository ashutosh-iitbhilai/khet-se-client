import { StateBadge, farmDisplayState } from './status';
import type { OnboardingView } from '@/services/onboarding.service';

/** Where the application stands and what the farmer should do next. */
export function StatusPanel({ data }: { data: OnboardingView }) {
  const app = data.application;
  const attention = ['ACTION_REQUIRED', 'REJECTED', 'SUSPENDED'].includes(app.state);
  return (
    <section className={`border p-5 ${attention ? 'border-danger/40 bg-danger/5' : 'border-line bg-white'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <StateBadge state={app.state} />
        <span className="text-sm">{data.nextStep}</span>
      </div>
      {app.reason && attention && (
        <p className="mt-3 text-sm">
          <strong>Reviewer’s note:</strong> {app.reason}
        </p>
      )}
      {(data.farms.length > 0 || data.certificate.state !== 'NOT_SUBMITTED') && (
        <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {data.farms.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 border border-line px-3 py-2">
              <span className="truncate">{f.name}</span>
              <StateBadge state={farmDisplayState(f.state, app.state)} />
            </li>
          ))}
          {data.certificate.state !== 'NOT_SUBMITTED' && (
            <li className="flex items-center justify-between gap-2 border border-line px-3 py-2">
              <span>Organic certificate</span>
              <StateBadge state={data.certificate.state} />
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
