// The SnapSense camera character and its stickers, from the Sticker buddy design.

export function Buddy({ dizzy = false }: { dizzy?: boolean }) {
  const limbs = `M96 206V240M164 206V240M36 130L12 156M224 130L250 ${dizzy ? 156 : 96}`
  return (
    <svg className={dizzy ? 'buddy dizzy' : 'buddy'} viewBox="-12 16 284 244" aria-hidden="true">
      <g transform="translate(5 8)" opacity="0.28">
      <g fill="#07245e" stroke="#07245e" strokeWidth="22" strokeLinejoin="round" strokeLinecap="round">
      <rect x="34" y="62" width="192" height="148" rx="38" />
      <rect x="62" y="40" width="58" height="40" rx="12" />
      <path d={limbs} fill="none" strokeWidth="35" />
      </g>
      </g>
      <g fill="#ffffff" stroke="#ffffff" strokeWidth="22" strokeLinejoin="round" strokeLinecap="round">
      <rect x="34" y="62" width="192" height="148" rx="38" />
      <rect x="62" y="40" width="58" height="40" rx="12" />
      <path d={limbs} fill="none" strokeWidth="35" />
      </g>
      <path d={limbs} fill="none" stroke="#07245e" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="62" y="40" width="58" height="40" rx="12" fill="#07245e" />
      <rect x="34" y="62" width="192" height="148" rx="38" fill="#0b5fe8" />
      <path d="M34 158C90 196 190 190 226 120V172A38 38 0 0 1 188 210H72A38 38 0 0 1 34 172Z" fill="#0848b8" />
      <rect x="182" y="78" width="26" height="16" rx="8" fill="#ffffff" />
      <circle cx="130" cy="136" r="52" fill="#07245e" />
      <circle cx="130" cy="136" r="43" fill="#ffffff" />
      {dizzy ? (
        <>
          <path d="M130 138c0-7 10-7 10 1 0 12-20 12-20-2 0-19 31-19 31 3 0 25-42 25-42-4 0-31 52-31 52 5" fill="none" stroke="#07245e" strokeWidth="7" strokeLinecap="round" />
          <ellipse cx="130" cy="198" rx="8" ry="6" fill="#07245e" />
        </>
      ) : (
        <>
          <circle cx="136" cy="134" r="27" fill="#07245e" />
          <circle cx="146" cy="123" r="9" fill="#ffffff" />
          <circle cx="126" cy="144" r="4" fill="#ffffff" />
          <path d="M112 194Q130 208 148 194" fill="none" stroke="#07245e" strokeWidth="6" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

export function Duck() {
  return (
    <svg className="duck" viewBox="50 60 310 280" aria-hidden="true">
      <g fill="#ffffff" stroke="#ffffff" strokeWidth="34" strokeLinejoin="round" strokeLinecap="round">
      <path d="M80 205C100 222 130 214 160 206C185 200 194 190 200 182L275 180C312 205 318 290 262 312C220 326 150 326 118 308C78 286 66 240 80 205Z" />
      <circle cx="236" cy="140" r="58" />
      <path d="M286 134C306 126 330 134 336 146C326 164 300 166 282 156Z" />
      </g>
      <defs>
      <clipPath id="bbs">
      <path d="M80 205C100 222 130 214 160 206C185 200 194 190 200 182L275 180C312 205 318 290 262 312C220 326 150 326 118 308C78 286 66 240 80 205Z" />
      </clipPath>
      <clipPath id="hbs">
      <circle cx="236" cy="140" r="58" />
      </clipPath>
      </defs>
      <path d="M80 205C100 222 130 214 160 206C185 200 194 190 200 182L275 180C312 205 318 290 262 312C220 326 150 326 118 308C78 286 66 240 80 205Z" fill="#ffd02e" />
      <path d="M60 270C130 312 240 300 320 220L330 340L60 340Z" fill="#eda910" clipPath="url(#bbs)" />
      <circle cx="236" cy="140" r="58" fill="#ffd02e" />
      <path d="M176 160C206 196 264 190 300 130L310 210L170 210Z" fill="#f5b91a" clipPath="url(#hbs)" />
      <path d="M120 244C146 228 196 230 214 246C210 282 176 296 148 284C132 277 122 262 120 244Z" fill="#ffdc5c" />
      <path d="M122 250C134 288 186 296 212 252C200 272 150 282 122 250Z" fill="#d9940a" />
      <path d="M286 134C306 126 330 134 336 146C326 164 300 166 282 156Z" fill="#f47a1f" />
      <path d="M284 148C304 152 322 150 336 146C326 164 300 166 282 156Z" fill="#c9550c" />
      <circle cx="256" cy="126" r="9" fill="#1d1a16" />
      <circle cx="259" cy="123" r="3" fill="#ffffff" />
      <ellipse cx="212" cy="108" rx="15" ry="8" fill="#fff0a8" transform="rotate(-32 212 108)" />
    </svg>
  )
}

export function Apple() {
  return (
    <svg className="apple" viewBox="0 0 120 124" aria-hidden="true">
      <g fill="#ffffff" stroke="#ffffff" strokeWidth="22" strokeLinejoin="round" strokeLinecap="round">
      <path d="M60 40C40 22 10 34 12 68C14 100 38 118 60 108C82 118 106 100 108 68C110 34 80 22 60 40Z" />
      <path d="M60 40Q60 20 72 10" fill="none" />
      </g>
      <path d="M60 40C40 22 10 34 12 68C14 100 38 118 60 108C82 118 106 100 108 68C110 34 80 22 60 40Z" fill="#e5383b" />
      <path d="M108 68C106 100 82 118 60 108C38 118 14 100 12 76C40 106 86 96 100 44Q109 54 108 68Z" fill="#b51f2c" />
      <path d="M60 42Q60 22 72 12" fill="none" stroke="#5b3a1e" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="34" cy="54" rx="7" ry="12" fill="#ff8f8a" transform="rotate(24 34 54)" />
    </svg>
  )
}

export function Thumb({ down = false }: { down?: boolean }) {
  return (
    <svg className={down ? 'thumb down' : 'thumb'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 11v9H3v-9zM7 11l4-8c2 0 3 1 3 3l-1 4h6c1.500 0 2.300 1.200 2 2.500l-1.500 6c-.300 1-1 1.500-2 1.500H7" />
    </svg>
  )
}
