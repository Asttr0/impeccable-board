/*
 * A little drawn face for each person, made from their member id: the same person always gets
 * the same face, on every screen and every device. Drawn as inline SVG, so nothing is fetched.
 */

const skins = ["#f6d2b8", "#eab68f", "#d39a6a", "#a8704a", "#7a4e30", "#f3c9a1"];
const backs = ["#ffd60a", "#ff8fab", "#8ecae6", "#95d5b2", "#cdb4db", "#ffb703", "#a0c4ff", "#f4a261"];
const hairs = ["#2b2d42", "#6b3e26", "#c9732b", "#e9c46a", "#9d4edd", "#d9442b", "#1d3557"];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function Avatar({ id, name, size = 32 }: { id: string; name: string; size?: number }) {
  const h = hash(id || name);
  const pick = <T,>(list: T[], shift: number) => list[(h >>> shift) % list.length];
  const back = pick(backs, 0);
  const skin = pick(skins, 3);
  const hair = pick(hairs, 6);
  const hairStyle = (h >>> 9) % 4;
  const eyes = (h >>> 12) % 3;
  const mouth = (h >>> 14) % 3;
  const glasses = (h >>> 17) % 5 === 0;
  return (
    <svg className="avatar" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={name}>
      <circle cx="20" cy="20" r="20" fill={back} />
      {hairStyle === 2 && <path d="M8 22c0-11 6-16 12-16s12 5 12 16v9H8z" fill={hair} />}
      <path d="M11 40c1-7 4.5-10 9-10s8 3 9 10z" fill={hair} opacity=".85" />
      <ellipse cx="20" cy="20" rx="9" ry="10" fill={skin} />
      {hairStyle === 0 && <path d="M10.5 18c.5-7 4.5-10 9.5-10s9 3 9.5 10c-3-3-6-4.5-9.5-4.5S13.5 15 10.5 18z" fill={hair} />}
      {hairStyle === 1 && <path d="M11 17c0-6 4-9.5 9-9.5 6 0 9 4 9 9-2-1.5-4-4-5-6-2 3-7 5.5-13 6.5z" fill={hair} />}
      {hairStyle === 2 && <path d="M11 18c1-6 5-9 9-9s8 3 9 9c-4-2-6-5-9-5s-5 3-9 5z" fill={hair} />}
      {hairStyle === 3 && <circle cx="20" cy="8.5" r="4" fill={hair} />}
      {hairStyle === 3 && <path d="M11 17.5c.5-5.5 4.5-8.5 9-8.5s8.5 3 9 8.5c-2.5-2-5.5-3-9-3s-6.5 1-9 3z" fill={hair} />}
      {eyes === 0 && <><circle cx="16.5" cy="20.5" r="1.3" fill="#2b2d42" /><circle cx="23.5" cy="20.5" r="1.3" fill="#2b2d42" /></>}
      {eyes === 1 && <><path d="M15 21q1.5-1.6 3 0M22 21q1.5-1.6 3 0" stroke="#2b2d42" strokeWidth="1.3" fill="none" strokeLinecap="round" /></>}
      {eyes === 2 && <><ellipse cx="16.5" cy="20.5" rx="1.1" ry="1.6" fill="#2b2d42" /><ellipse cx="23.5" cy="20.5" rx="1.1" ry="1.6" fill="#2b2d42" /></>}
      {glasses && <><circle cx="16.5" cy="20.5" r="3" stroke="#2b2d42" strokeWidth="1" fill="none" /><circle cx="23.5" cy="20.5" r="3" stroke="#2b2d42" strokeWidth="1" fill="none" /><path d="M19.5 20.5h1" stroke="#2b2d42" strokeWidth="1" /></>}
      {mouth === 0 && <path d="M17 25q3 2.6 6 0" stroke="#2b2d42" strokeWidth="1.3" fill="none" strokeLinecap="round" />}
      {mouth === 1 && <ellipse cx="20" cy="25.5" rx="1.6" ry="1.2" fill="#2b2d42" />}
      {mouth === 2 && <path d="M17.5 25.5h5" stroke="#2b2d42" strokeWidth="1.3" strokeLinecap="round" />}
      <circle cx="14" cy="24" r="1.4" fill="#ff8fab" opacity=".55" />
      <circle cx="26" cy="24" r="1.4" fill="#ff8fab" opacity=".55" />
    </svg>
  );
}
