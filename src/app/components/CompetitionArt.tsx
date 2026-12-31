import type { EventSlug } from "@/lib/events";

function Innovation() {
  return (
    <>
      <circle className="diagram-dim" cx="200" cy="98" r="68" strokeDasharray="3 6" />
      <path className="diagram-dim" d="M36 112h48l27-27h26m-71 64h47l21-21h13m115-36h24l29-29h49m-109 72h44l25 25h35" />
      <path className="diagram-dim" d="M164 30v19m72-19v19M146 151v20h-26m134-20v20h26" />
      <circle className="diagram-node" cx="37" cy="112" r="4" />
      <circle className="diagram-node" cx="66" cy="149" r="4" />
      <circle className="diagram-node" cx="364" cy="63" r="4" />
      <circle className="diagram-node" cx="359" cy="160" r="4" />
      <path className="diagram-node" d="M183 135v-8c0-8-5-12-10-18a35 35 0 1 1 54 0c-5 6-10 10-10 18v8z" strokeWidth="2.5" />
      <path className="diagram-signal" d="M186 136h28m-26 9h24m-21 9h18m-9-47v24m-11-37 11 13 11-13" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path className="diagram-signal" d="M200 46V35m-30 21-7-8m67 8 7-8m-82 36h-9m99 0h9" strokeLinecap="round" />
    </>
  );
}

function Algorithm() {
  const values = [16, 31, 22, 35, 26];

  return (
    <>
      <path className="diagram-dim" d="M33 153V50h334v103H33z M33 68h334 M57 153v13h286v-13" />
      <path className="diagram-dim" d="M50 59h3m7 0h3m7 0h3m200 0h76" strokeLinecap="round" />
      <path d="M80 83H68v52h12m240-52h12v52h-12" strokeWidth="2.2" strokeLinecap="round" />
      {values.map((height, index) => (
        <g key={height} transform={`translate(${88 + index * 46}, 0)`}>
          <rect className={index === 3 ? "diagram-node diagram-signal" : "diagram-node"} y="83" width="40" height="52" rx="3" />
          <path className={index === 3 ? "diagram-signal" : undefined} d={`M20 123v-${height}`} strokeWidth="6" strokeLinecap="round" />
          <path className="diagram-dim" d="M17 145h6" strokeLinecap="round" />
        </g>
      ))}
      <path className="diagram-signal" d="m241 45 5-5 5 5m6-6-2 8m6-7 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

const wave = [6, 11, 14, 25, 17, 37, 54, 40, 25, 18, 32, 10, 6];

function Studio() {
  return (
    <>
      <ellipse className="diagram-dim" cx="200" cy="171" rx="108" ry="22" />
      <ellipse className="diagram-dim" cx="200" cy="171" rx="70" ry="12" />
      <path className="diagram-dim" d="M37 110h326M77 28l70 132m176-132-70 132" />
      {wave.map((height, index) =>
        <path key={index} d={`M${44 + index * 9} ${110 - height / 2}v${height}m${312 - index * 18} -${height}v${height}`} strokeLinecap="round" opacity={0.35 + index * 0.045} />,
      )}
      <rect className="diagram-node" x="185" y="59" width="30" height="65" rx="15" strokeWidth="2.4" />
      <path className="diagram-signal" d="M191 81h5m8 0h5m-18 11h5m8 0h5m-18 11h5m8 0h5" />
      <path d="M176 104v6a24 24 0 0 0 48 0v-6m-24 30v25m-17 0h34" strokeWidth="2.4" strokeLinecap="round" />
    </>
  );
}

const visuals = { "agentic-ai": Innovation, "dsa-challenge": Algorithm, "english-speaking": Studio } satisfies Record<EventSlug, () => React.JSX.Element>;

export default function CompetitionArt({ slug }: { slug: EventSlug }) {
  const Drawing = visuals[slug];

  return (
    <div className="competition-art" aria-hidden="true">
      <svg className="competition-diagram" viewBox="0 0 400 205" fill="none" focusable="false">
        <Drawing />
      </svg>
    </div>
  );
}
