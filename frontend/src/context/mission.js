import { createContext, useContext } from "react";

export const MissionContext = createContext(null);
export const useMission = () => useContext(MissionContext);
