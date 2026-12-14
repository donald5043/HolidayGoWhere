import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

function start() {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateSW(true)
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return

      const checkForUpdate = () => {
        if (navigator.onLine) registration.update()
      }

      checkForUpdate()
      window.setInterval(checkForUpdate, 30 * 60 * 1000)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate()
      })
    },
  })

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

// 從舊的 GitHub Pages 網址轉過來、而且帶著舊資料時，先把收藏等資料搬進來，
// 再開站，畫面一出來就看得到。一般開站不會載入這段程式。
if (window.location.hash.startsWith('#ghp-import=')) {
  import('./lib/githubPagesImport')
    .then(({ importFromGithubPages }) => importFromGithubPages())
    .catch(() => {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    })
    .finally(start)
} else {
  start()
}
