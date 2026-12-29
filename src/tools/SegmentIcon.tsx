import React from 'react';

interface SegmentIconProps {
  className?: string;
}

/**
 * Icon representing a mathematical line segment (duž) with two distinct endpoints.
 */
export const SegmentIcon: React.FC<SegmentIconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="5.5" y1="18.5" x2="18.5" y2="5.5" />
    <circle cx="5.5" cy="18.5" r="2.3" fill="currentColor" stroke="none" />
    <circle cx="18.5" cy="5.5" r="2.3" fill="currentColor" stroke="none" />
  </svg>
);
