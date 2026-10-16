import React, {createContext, useContext, useEffect, useState} from 'react';
import NetInfo from '@react-native-community/netinfo';

const Ctx = createContext({online: true});

export function NetworkProvider({children}) {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener(state => setOnline(Boolean(state.isConnected))), []);
  return <Ctx.Provider value={{online}}>{children}</Ctx.Provider>;
}
export const useNetwork = () => useContext(Ctx);
