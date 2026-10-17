import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

const Ctx = createContext({ online: true });

export function NetworkProvider({ children }) {
  const [online, setOnline] = useState(true);

  useEffect(() => NetInfo.addEventListener((state) => {
    // Treat a known lack of internet reachability as offline even when the
    // device remains connected to Wi-Fi or a mobile network.
    setOnline(state.isConnected === true && state.isInternetReachable !== false);
  }), []);

  const value = useMemo(() => ({ online }), [online]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useNetwork = () => useContext(Ctx);
