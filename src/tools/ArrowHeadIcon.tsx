import React from 'react';
import { ArrowHeadStyle } from '../board/types';

interface ArrowHeadIconProps {
  style: ArrowHeadStyle;
  direction?: 'left' | 'right';
  className?: string;
}

export const ARROW_HEAD_STYLES: ArrowHeadStyle[] = [
  'none',
  'triangle',
  'open',
  'dot',
  'bar',
  'diamond',
];

/**
 * Compact SVG icon previewing an arrowhead style at either the start (left) or end (right).
 */
export const ArrowHeadIcon: React.FC<ArrowHeadIconProps> = ({
  style,
  direction = 'right',
  className = 'w-5 h-3.5',
}) => {
  const flip = direction === 'left' ? 'scale(-1, 1) translate(-24, 0)' : undefined;
  return (
    <svg
      viewBox="0 0 24 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <g transform={flip}>
        <line x1="2" y1="7" x2="18" y2="7" />
        {style === 'triangle' && (
          <polygon points="22,7 14,2.5 14,11.5" fill="currentColor" stroke="none" />
        )}
        {style === 'open' && <polyline points="14,2.5 21,7 14,11.5" />}
        {style === 'dot' && <circle cx="19" cy="7" r="3.2" fill="currentColor" stroke="none" />}
        {style === 'bar' && <line x1="19" y1="2.2" x2="19" y2="11.8" />}
        {style === 'diamond' && (
          <polygon points="22,7 17,3 12,7 17,11" fill="currentColor" stroke="none" />
        )}
      </g>
    </svg>
  );
};
