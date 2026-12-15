import { useEffect, useState } from 'react'
import type { Place } from '../data'
import { fetchPlaces } from '../lib/fetchPlaces'

export function usePlaces() {
  const [places, setPlaces] = useState<Place[]>([])
  const [placeCache, setPlaceCache] = useState<Partial<Record<string, Place[]>>>({})
  const [placesStatus, setPlacesStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let active = true
    fetchPlaces('data/places-featured.json')
      .then((featured) => {
        if (!active) return
        setPlaces(featured)
        setPlaceCache({ 全部: featured })
        setPlacesStatus('ready')
      })
      .catch(() => {
        if (active) setPlacesStatus('error')
      })
    return () => {
      active = false
    }
  }, [])

  return { places, setPlaces, placeCache, setPlaceCache, placesStatus, setPlacesStatus }
}
