import { JourneySteps } from "./journey-steps";

/** Split sign-in page: brand picture on one side, the form on the other. Phones see only the form. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between gap-8 overflow-hidden bg-linear-to-br from-[#0b6fd6] to-[#062f63] p-12 text-white lg:flex">
        <div>
          <p className="text-overline text-white/80">Travelco Visa Centre</p>
          <h2 className="mt-2 text-number">Visa Management</h2>
          <p className="mt-2 max-w-[420px] text-body-lg text-white/85">From the first consultation to the visa decision, in one place.</p>
        </div>
        <TravelArt />
        <JourneySteps />
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-[380px] motion-safe:animate-[rise-in_0.4s_ease-out]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/tvc-logo.webp" alt="Travelco Visa Centre" className="mx-auto mb-6 w-44" />
          {children}
        </div>
      </section>
    </main>
  );
}

/** Original illustration: globe, flight path and a passport. */
function TravelArt() {
  return (
    <svg aria-hidden viewBox="0 0 480 300" className="mx-auto w-full max-w-[520px]" fill="none">
      <g stroke="#fff" strokeOpacity="0.28" strokeWidth="1.5">
        <circle cx="240" cy="150" r="128" />
        <ellipse cx="240" cy="150" rx="56" ry="128" />
        <ellipse cx="240" cy="150" rx="104" ry="128" />
        <path d="M112 150h256M129 86h222M129 214h222" />
      </g>
      <path d="M40 232C110 70 300 20 436 82" stroke="#ffb000" strokeWidth="2.5" strokeDasharray="7 9" strokeLinecap="round" />
      <circle cx="40" cy="232" r="7" fill="#ffb000" />
      <g className="motion-safe:animate-[float_5s_ease-in-out_infinite]">
        <path transform="translate(436 82) rotate(115) scale(1.7) translate(-12 -12)" fill="#fff" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.500-1 3.500 1v-1.500L13 19v-5.500z" />
      </g>
      <g transform="rotate(-8 205 165)">
        <rect x="150" y="88" width="116" height="158" rx="12" fill="#0a1f44" stroke="#fff" strokeOpacity="0.35" />
        <g stroke="#ffd166" strokeWidth="2">
          <circle cx="208" cy="152" r="28" />
          <ellipse cx="208" cy="152" rx="12" ry="28" />
          <path d="M180 152h56" />
        </g>
        <rect x="174" y="199" width="68" height="7" rx="3.5" fill="#ffd166" />
        <rect x="188" y="214" width="40" height="5" rx="2.5" fill="#ffd166" fillOpacity="0.6" />
      </g>
      <g className="motion-safe:animate-[float_6s_ease-in-out_infinite]">
        <rect x="270" y="178" width="132" height="54" rx="12" fill="#fff" />
        <circle cx="298" cy="205" r="14" fill="#067647" />
        <path d="M291 205l5 5 9-10" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="322" y="194" width="62" height="8" rx="4" fill="#101828" />
        <rect x="322" y="209" width="44" height="6" rx="3" fill="#98a2b3" />
      </g>
    </svg>
  );
}
