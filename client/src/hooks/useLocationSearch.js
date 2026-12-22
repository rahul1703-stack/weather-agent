import { useState, useEffect, useRef } from 'react';
import { searchCities } from '../lib/api';
import { GEOCODING_DEBOUNCE_MS } from '../config';

/**
 * Debounced city search hook
 * Searches Open-Meteo geocoding API with configurable debounce.
 */
export function useLocationSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!query || query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    let isCurrentRequest = true;
    setResults([]);
    setLoading(true);
    setError(null);
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await searchCities(query.trim());
        if (isCurrentRequest) setResults(data.results || []);
      } catch (err) {
        if (isCurrentRequest) {
          setError(err.message);
          setResults([]);
        }
      } finally {
        if (isCurrentRequest) setLoading(false);
      }
    }, GEOCODING_DEBOUNCE_MS);

    return () => {
      isCurrentRequest = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const clear = () => {
    setQuery('');
    setResults([]);
    setError(null);
  };

  return { query, setQuery, results, loading, error, clear };
}
