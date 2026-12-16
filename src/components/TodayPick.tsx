import { useEffect, useMemo, useState } from 'react'
import { CloudRain, MapPin, Sparkles, Thermometer, Users, Wind } from 'lucide-react'
import type { Place } from '../data'
import { fetchLiveConditions, pointKey, type ConditionsResult } from '../lib/liveConditions'
import {
  aqiLabel,
  dayTypeText,
  distanceKm,
  isTodayCandidate,
  outingWindow,
  rankTodayPicks,
  scoreTodayPick,
  type PlaceConditions,
  type TodayPick as Pick,
} from '../lib/todayPick'

type Props = {
  places: Place[]
  userLocation: { lat: number; lng: number } | null
  onOpenPlace: (place: Place) => void
}

const MAX_CANDIDATES = 24
const NEAR_KM = 40
const FAR_KM = 80
const EMPTY_CONDITIONS: PlaceConditions = { rainMax: null, tempMax: null, aqiMax: null }

type Candidate = { place: Place; distanceKm: number | null }

function pickCandidates(places: Place[], userLocation: Props['userLocation'], dateKey: string) {
  const usable = places.filter((place) => isTodayCandidate(place, dateKey) && Number.isFinite(place.lat) && Number.isFinite(place.lng))
  if (!userLocation) {
    return { maxKm: FAR_KM, list: usable.slice(0, MAX_CANDIDATES).map((place) => ({ place, distanceKm: null })) as Candidate[] }
  }
  const withDistance = usable
    .map((place) => ({ place, distanceKm: distanceKm(userLocation, place) }))
    .sort((first, second) => first.distanceKm - second.distanceKm)
  const near = withDistance.filter((item) => item.distanceKm <= NEAR_KM)
  if (near.length >= 3) return { maxKm: NEAR_KM, list: near.slice(0, MAX_CANDIDATES) }
  return { maxKm: FAR_KM, list: withDistance.slice(0, MAX_CANDIDATES) }
}

export function TodayPick({ places, userLocation, onOpenPlace }: Props) {
  // 開頁那一刻決定看「今天剩下的時段」還是「明天」
  const [outing] = useState(() => outingWindow(new Date()))
  const { list: candidates, maxKm } = useMemo(
    () => pickCandidates(places, userLocation, outing.dateKey),
    [places, userLocation, outing.dateKey],
  )
  const candidateKey = candidates.map((item) => item.place.id).join('|')
  const [result, setResult] = useState<{ key: string; data: ConditionsResult | null } | null>(null)

  useEffect(() => {
    if (!candidates.length) return
    const controller = new AbortController()
    fetchLiveConditions(candidates.map((item) => item.place), outing, controller.signal)
      .then((data) => setResult({ key: candidateKey, data }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key: candidateKey, data: null })
      })
    return () => controller.abort()
    // candidateKey 已涵蓋 candidates 的變化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateKey, outing])

  const loaded = result?.key === candidateKey
  const conditions = loaded ? result?.data : null
  const picks: Pick[] = useMemo(() => {
    if (!loaded) return []
    return rankTodayPicks(
      candidates.map(({ place, distanceKm: km }) =>
        scoreTodayPick(place, conditions?.byPoint.get(pointKey(place)) ?? EMPTY_CONDITIONS, { window: outing, distanceKm: km, maxKm }),
      ),
    )
  }, [loaded, candidates, conditions, outing, maxKm])

  if (!candidates.length) return null

  const liveNote = !loaded
    ? null
    : conditions?.weatherOk
      ? conditions.airOk ? null : '空品預報暫時抓不到，這次先不算空品。'
      : '天氣預報暫時抓不到，這次只用人潮推估和距離排序。'

  return (
    <section className="phase-section today-pick" aria-label={`${outing.label}去哪最舒服`}>
      <div className="phase-section-head">
        <span className="phase-plan-label"><Sparkles size={16} /> {outing.label}去哪最舒服</span>
        <h2>{outing.label}是{dayTypeText(outing.dateKey)}，依降雨、人潮、空品和距離排好了。</h2>
      </div>

      {!loaded ? (
        <div className="today-pick-loading" role="status">正在查附近景點的天氣與空品…</div>
      ) : (
        <ol className="today-pick-list">
          {picks.map((pick, index) => (
            <li key={pick.place.id}>
              <button type="button" className="today-pick-card" onClick={() => onOpenPlace(pick.place)}>
                <span className="today-pick-rank" aria-hidden="true">{index + 1}</span>
                <span className="today-pick-body">
                  <span className="today-pick-title">
                    <strong>{pick.place.name}</strong>
                    <span className="today-pick-score" aria-label={`舒適分數 ${pick.score} 分`}>{pick.score}<small>分</small></span>
                  </span>
                  <span className="today-pick-reason">{pick.reason}</span>
                  <span className="today-pick-chips">
                    {pick.conditions.rainMax !== null && (
                      <span><CloudRain size={12} />降雨 {pick.conditions.rainMax}%</span>
                    )}
                    {pick.conditions.tempMax !== null && pick.conditions.tempMax >= 30 && (
                      <span><Thermometer size={12} />最高 {pick.conditions.tempMax}°C</span>
                    )}
                    <span className={`crowd-${pick.crowd.label}`}><Users size={12} />預估{pick.crowd.label}</span>
                    {pick.conditions.aqiMax !== null && (
                      <span><Wind size={12} />空品{aqiLabel(pick.conditions.aqiMax)}</span>
                    )}
                    <span><MapPin size={12} />{pick.distanceKm !== null ? `${pick.distanceKm.toFixed(pick.distanceKm < 10 ? 1 : 0)} 公里` : pick.place.city}</span>
                    <span>{pick.place.setting}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}

      <p className="today-pick-note">
        {liveNote ? `${liveNote} ` : ''}
        天氣與空品是 Open-Meteo 的預報（空品來自歐盟 CAMS 模型），人潮是依假日、寒暑假和景點類型推估，不是即時人數。
        {!userLocation && ' 開啟定位後會改排你附近的地方。'}
      </p>
    </section>
  )
}
