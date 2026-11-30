import type { RouteObject } from "react-router-dom"
import AddScreen from "@/screens/addScreen"
import DeviceScreen from "@/screens/deviceScreen"
import HomeScreen from "@/screens/homeScreen"
import NotFoundScreen from "@/screens/notFoundScreen"

/** The client routes. The last entry is the catch-all 404 page. */
export const routes: RouteObject[] = [
  { index: true, element: <HomeScreen /> },
  { path: "add", element: <AddScreen /> },
  { path: "devices/:id", element: <DeviceScreen /> },
  { path: "devices/:id/settings/*", element: <DeviceScreen /> },
  { path: "*", element: <NotFoundScreen /> },
]
