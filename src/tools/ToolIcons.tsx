import React from 'react';
import { ToolType } from '../board/types';

interface IconProps {
  className?: string;
}

export const LassoToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 4.5C6.8 4.5 3.5 7.4 3.5 11.2c0 3.7 3.6 6.3 8.5 6.3 4.8 0 8.5-2.6 8.5-6.3 0-3.8-3.4-6.7-8.5-6.7Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeDasharray="3.2 2.4"
      strokeLinecap="round"
    />
    <circle cx="9.2" cy="17.2" r="2.1" stroke="currentColor" strokeWidth="1.8" fill="currentColor" fillOpacity="0.15" />
    <path d="M9.5 19.3c0 1.4 1.2 2.4 2.8 2.4 1.3 0 2.2-.7 2.6-1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const SelectArrowToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5.5 3.5 18.5 12l-5.6 1.5 2.7 5.5-2.1 1-2.7-5.5L6.5 18 5.5 3.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      fill="currentColor"
      fillOpacity="0.15"
    />
  </svg>
);

export const PanHandToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M8.5 11.5V5.8a1.2 1.2 0 1 1 2.4 0v4.7m0-5.7a1.2 1.2 0 1 1 2.4 0v5.7m0-4.7a1.2 1.2 0 1 1 2.4 0v5.2m0-3.3a1.2 1.2 0 1 1 2.4 0v6.3a6.2 6.2 0 0 1-6.2 6.2h-.9a5.8 5.8 0 0 1-4.8-2.6l-2.3-3.5a1.3 1.3 0 0 1 2.1-1.5l1.5 1.7V11.5Z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const PenStylusToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M15.8 3.6a2.1 2.1 0 0 1 3 0l1.6 1.6a2.1 2.1 0 0 1 0 3L8.8 19.8 3.5 21l1.2-5.3L15.8 3.6Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      fill="currentColor"
      fillOpacity="0.12"
    />
    <path d="m13.7 5.7 4.6 4.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="m4.7 15.7 3.6 3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const HighlighterToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="m14.8 3.5 5.7 5.7-8.7 8.7-5.7-5.7 8.7-8.7Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path
      d="m6.1 12.2-1.8 4.4 3.1 3.1 4.4-1.8"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M3.5 20.8h12.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.55" />
  </svg>
);

export const LaserPointerToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="m3.8 20.2 8.2-8.2m0 0 1.8-1.8a1.4 1.4 0 0 0-2-2l-1.8 1.8 2 2Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="16.8" cy="7.2" r="2.1" fill="currentColor" />
    <path
      d="M16.8 2.6v1.8M16.8 10v1.8M12.2 7.2H14M19.6 7.2h1.8M13.6 4l1.2 1.2M18.8 9.2 20 10.4M20 4l-1.2 1.2"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

export const EraserBlockToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="m15.2 4.2 4.8 4.8a1.8 1.8 0 0 1 0 2.5L10.8 20.7H5.7l-2.3-2.3a1.8 1.8 0 0 1 0-2.5L12.7 4.2a1.8 1.8 0 0 1 2.5 0Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="m8.2 11.2 4.8 4.8" stroke="currentColor" strokeWidth="1.8" />
    <path d="M5.7 20.7h14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const PointToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="3.4" fill="currentColor" />
    <path d="M12 3.5v3.2M12 17.3v3.2M3.5 12h3.2M17.3 12h3.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const SegmentToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <line x1="5.8" y1="18.2" x2="18.2" y2="5.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="5.5" cy="18.5" r="2.3" fill="currentColor" />
    <circle cx="18.5" cy="5.5" r="2.3" fill="currentColor" />
  </svg>
);

export const VectorArrowToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 19 18.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M11.5 5.5h7v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="5" cy="19" r="1.8" fill="currentColor" />
  </svg>
);

export const AngleToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M19 18.5H5L16.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M10.2 13.2a6.8 6.8 0 0 1 2.5 5.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="5" cy="18.5" r="1.8" fill="currentColor" />
  </svg>
);

export const CircleToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    <path d="M12 12h6.8" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2.2 2" />
  </svg>
);

export const EllipseToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <ellipse cx="12" cy="12" rx="9" ry="5.6" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
  </svg>
);

export const RectangleToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4.5" y="5.5" width="15" height="13" rx="1.6" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="4.5" cy="5.5" r="1.4" fill="currentColor" />
    <circle cx="19.5" cy="18.5" r="1.4" fill="currentColor" />
  </svg>
);

export const PolygonToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="12,3.8 20,9.6 17,19 7,19 4,9.6"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="3.8" r="1.4" fill="currentColor" />
    <circle cx="20" cy="9.6" r="1.4" fill="currentColor" />
    <circle cx="17" cy="19" r="1.4" fill="currentColor" />
    <circle cx="7" cy="19" r="1.4" fill="currentColor" />
    <circle cx="4" cy="9.6" r="1.4" fill="currentColor" />
  </svg>
);

export const DimensionToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4 6v12M20 6v12M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M8 9.2 4.8 12 8 14.8M16 9.2l3.2 2.8-3.2 2.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const TextToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 6.5V5h14v1.5M12 5v14M9 19h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FormulaSigmaToolIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M17.5 6.5V5H6.5l5.8 7-5.8 7h11v-1.5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ToolIcon: React.FC<{
  tool: ToolType;
  className?: string;
  selectMode?: 'lasso' | 'rect';
}> = ({ tool, className = 'w-4 h-4', selectMode = 'lasso' }) => {
  switch (tool) {
    case 'select':
      return selectMode === 'lasso' ? (
        <LassoToolIcon className={className} />
      ) : (
        <SelectArrowToolIcon className={className} />
      );
    case 'pan':
      return <PanHandToolIcon className={className} />;
    case 'pen':
      return <PenStylusToolIcon className={className} />;
    case 'highlighter':
      return <HighlighterToolIcon className={className} />;
    case 'laser':
      return <LaserPointerToolIcon className={className} />;
    case 'eraser':
      return <EraserBlockToolIcon className={className} />;
    case 'point':
      return <PointToolIcon className={className} />;
    case 'segment':
      return <SegmentToolIcon className={className} />;
    case 'arrow':
      return <VectorArrowToolIcon className={className} />;
    case 'angle':
      return <AngleToolIcon className={className} />;
    case 'circle':
      return <CircleToolIcon className={className} />;
    case 'ellipse':
      return <EllipseToolIcon className={className} />;
    case 'rectangle':
      return <RectangleToolIcon className={className} />;
    case 'polygon':
      return <PolygonToolIcon className={className} />;
    case 'dimension':
      return <DimensionToolIcon className={className} />;
    case 'text':
      return <TextToolIcon className={className} />;
    case 'katex':
      return <FormulaSigmaToolIcon className={className} />;
  }
};
