type MascotVariant =
  | 'waving'
  | 'map'
  | 'favorites'
  | 'noResults'
  | 'rainy'
  | 'appIcon'
  | 'head'
  | 'qBao'
  | 'qMom'
  | 'family'
  | 'surprised'
  | 'thinking'
  | 'camera'
  | 'running'

type MascotProps = {
  variant?: MascotVariant
  className?: string
  alt?: string
  loading?: 'eager' | 'lazy'
}

const mascotSrc: Record<MascotVariant, string> = {
  waving: 'mascot/q-pang-waving-premium.png',
  map: 'mascot/q-pang-map-premium.png',
  favorites: 'mascot/q-pang-favorites.png',
  noResults: 'mascot/q-pang-no-results.png',
  rainy: 'mascot/q-pang-rainy.png',
  appIcon: 'brand/q-pang-app-icon-192.png',
  // 頭像類角色在畫面上最大約 104px，用縮小的 WebP（原圖 PNG 數百 KB，會拖慢首頁）
  head: 'mascot/small/q-pang-head.webp',
  qBao: 'mascot/small/q-bao.webp',
  qMom: 'mascot/small/q-mom.webp',
  family: 'mascot/q-pang-family.png',
  surprised: 'mascot/q-pang-surprised.webp',
  thinking: 'mascot/q-pang-thinking.webp',
  camera: 'mascot/q-pang-camera.webp',
  running: 'mascot/q-pang-running.webp',
}

function assetUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path}`
}

export function Mascot({ variant = 'waving', className = '', alt = '', loading = 'lazy' }: MascotProps) {
  return (
    <img
      src={assetUrl(mascotSrc[variant])}
      alt={alt}
      className={`mascot-figure mascot-figure--${variant} ${className}`.trim()}
      loading={loading}
      decoding="async"
      draggable={false}
      onError={(event) => {
        const image = event.currentTarget
        if (image.dataset.fallbackApplied) return
        image.dataset.fallbackApplied = 'true'
        image.src = assetUrl(mascotSrc.appIcon)
      }}
    />
  )
}
