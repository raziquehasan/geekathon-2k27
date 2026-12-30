import type { EventSlug } from "@/lib/events";

const nodes = [
  [30, 115], [77, 60], [91, 168], [110, 104], [136, 36],
  [191, 159], [181, 48], [224, 109], [248, 54], [266, 157],
  [307, 95], [344, 46], [365, 139],
];

function AgentNetwork() {
  return (
    <>
      <path className="diagram-dim" d="M30 115 77 60 136 36 181 48 248 54 344 46 365 139 266 157 191 159 91 168 30 115Z" />
      <path className="diagram-dim" d="m77 60 33 44-19 64m19-64 26-68m45 12 43 61-33 50m33-50 24-55 59 41 37-49m-37 49 58 44m-58-44-41 62" />
      <path d="m91 168 89-64-70 0m70 0 1-56m-1 56 11 55m-11-55 44 5 42 48m-42-48 83-14" />
      <circle className="diagram-dim" cx="180" cy="104" r="55" />
      <circle className="diagram-dim" cx="180" cy="104" r="70" strokeDasharray="4 7" />
      <path d="M180 76l24 14v28l-24 14-24-14V90z M180 84v40m-18-29 36 19m-36 0 36-19" />
      <circle className="diagram-signal" cx="180" cy="104" r="5.5" />
      {nodes.map(([x, y]) => <circle className="diagram-node" key={`${x}-${y}`} cx={x} cy={y} r={3} />)}
    </>
  );
}

function Algorithm() {
  return (
    <>
      <path className="diagram-dim" d="M40 52h320v109H40z M40 73h320 M69 161v14h263v-14 M101 52V40h198v12" />
      <circle className="diagram-node" cx="54" cy="62" r="2" />
      <circle className="diagram-node" cx="64" cy="62" r="2" />
      <circle className="diagram-node" cx="74" cy="62" r="2" />
      <path d="m115 95-28 21 28 20m52-46-23 51m44-46 28 21-28 20" strokeWidth="2.8" strokeLinecap="square" />
      <path d="M285 105v12m-27 9v-9h55v9" />
      <path className="diagram-dim" d="M237 85v65" />
      <rect className="diagram-node" x="276" y="89" width="18" height="16" rx="2" />
      <rect className="diagram-node" x="250" y="126" width="16" height="16" rx="2" />
      <rect className="diagram-node" x="305" y="126" width="16" height="16" rx="2" />
      <path className="diagram-signal" d="M326 106h15m-9 7h9m-4 7h4" />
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

const visuals = { "agentic-ai": AgentNetwork, "dsa-challenge": Algorithm, "english-speaking": Studio } satisfies Record<EventSlug, () => React.JSX.Element>;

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
