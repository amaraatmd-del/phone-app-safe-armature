import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { errorText } from './format';

/** Дэлгэц нээгдэх бүрт өгөгдлийг шинэчилнэ. `load` нь useCallback-аар тогтвортой байх ёстой. */
export function useLoad<T>(load: () => Promise<T>, every = 20_000) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const result = await load();
      if (id === latest.current) { setData(result); setError(''); }
    } catch (e) {
      if (id === latest.current) setError(errorText(e));
    }
  }, [load]);

  useFocusEffect(useCallback(() => {
    void reload();
    // Бусад борлуулагчийн өөрчлөлт харагдахын тулд дэлгэц нээлттэй үед тогтмол шинэчилнэ.
    const timer = setInterval(() => void reload(), every);
    return () => { clearInterval(timer); latest.current++; };
  }, [reload, every]));

  const refresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };
  return { data, error, refreshing, refresh, reload };
}
