import React, { type ComponentProps } from "react";

import ChartCard from "@/components/ChartCard";

type WeatherCardProps = Omit<
  ComponentProps<typeof ChartCard>,
  "type" | "monitoring"
>;

export default function WeatherCard(
  props: WeatherCardProps,
) {
  return (
    <ChartCard
      type="weather"
      monitoring={null}
      {...props}
    />
  );
}
