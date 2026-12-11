'use client';

import React, { Fragment } from 'react';
import type {
  PuckNode,
  PuckPageData,
  PublicSiteSettings,
  ServiceItem,
} from '../../lib/types.ts';
import { puckConfig } from '../../lib/puck/config.tsx';
import { StudioProvider } from '../../lib/puck/studio-context.tsx';

type ComponentEntry = {
  render: (props: Record<string, unknown>) => React.ReactNode;
};

/**
 * Renders saved Puck data without loading the Puck editor runtime.
 * The admin keeps the full editor; public pages only need the block map.
 */
export default function PuckPage({
  data,
  settings,
  services,
}: {
  data: PuckPageData;
  settings: PublicSiteSettings;
  services: ServiceItem[];
}) {
  const entries = puckConfig.components as unknown as Record<
    string,
    ComponentEntry | undefined
  >;

  return (
    <StudioProvider settings={settings} services={services}>
      {data.content.map((node: PuckNode, index: number) => {
        const entry = entries[node.type];
        if (!entry) return null;
        const id = node.props.id;
        const key = typeof id === 'string' && id ? id : `${node.type}-${index}`;
        return <Fragment key={key}>{entry.render(node.props)}</Fragment>;
      })}
    </StudioProvider>
  );
}
