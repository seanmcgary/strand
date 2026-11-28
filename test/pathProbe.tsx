import { withRouter, type RouterProps } from "@/lib/withRouter"

/** Renders the router's path in a hidden element, for `seamPath` in test/seamApp.tsx. */
export const PathProbe = withRouter(({ location }: RouterProps) => (
  <output hidden data-seam-path>
    {location.pathname}
  </output>
))
