export type BackgroundType =
  | 'white'
  | 'millimeter'
  | 'grid-5mm'
  | 'grid-1cm'
  | 'dots'
  | 'coordinate';

export type ToolType =
  | 'select'
  | 'pan'
  | 'pen'
  | 'highlighter'
  | 'laser'
  | 'eraser'
  | 'point'
  | 'segment'
  | 'arrow'
  | 'angle'
  | 'circle'
  | 'ellipse'
  | 'rectangle'
  | 'polygon'
  | 'dimension'
  | 'text'
  | 'katex';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type PolygonMode = 'freehand' | 'regular';
export type CircleMode = 'center' | 'bbox';
export type ArrowHeadStyle = 'none' | 'triangle' | 'open' | 'dot' | 'bar' | 'diamond';

export interface Vec2 {
  x: number;
  y: number;
}

export interface StrokePoint extends Vec2 {
  pressure?: number;
  tiltBoost?: number;
}

export interface EraseStroke {
  points: Vec2[];
  radius: number;
}

export interface BaseBoardObject {
  id: string;
  color: string;
  width: number;
  dashed?: boolean;
  strokeStyle?: StrokeStyle;
  opacity?: number;
  zIndex?: number;
  locked?: boolean;
  visible?: boolean;
  rotation?: number; // radians
  groupId?: string;
  label?: string;
  eraseStrokes?: EraseStroke[];
}

export interface PointLabelEntry {
  label: string;
  subIndex?: string;
}

export interface PointObj extends BaseBoardObject {
  type: 'point';
  x: number;
  y: number;
  radius?: number;
  subIndex?: string;
}

export interface FreehandObj extends BaseBoardObject {
  type: 'freehand';
  points: StrokePoint[];
  isPenPressure?: boolean;
  isHighlighter?: boolean;
  minWidthRatio?: number;
  maxWidthRatio?: number;
}

export interface SegmentObj extends BaseBoardObject {
  type: 'segment';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'segment' | 'ray' | 'line' | 'arrow';
  showLength?: boolean;
  showEndpoints?: boolean;
  showEndpointLabels?: boolean;
  endpointLabels?: PointLabelEntry[];
  extendStart?: boolean;
  extendEnd?: boolean;
  tickMarks?: 0 | 1 | 2 | 3;
  startArrow?: ArrowHeadStyle;
  endArrow?: ArrowHeadStyle;
  showVectorLabel?: boolean;
  vectorLabel?: string;
  vectorSubIndex?: string;
}

export interface PolylineObj extends BaseBoardObject {
  type: 'polyline';
  points: Vec2[];
  showEndpoints?: boolean;
  showEndpointLabels?: boolean;
  endpointLabels?: PointLabelEntry[];
  showLength?: boolean;
  extendStart?: boolean;
  extendEnd?: boolean;
  closed?: boolean;
}

export interface CircleObj extends BaseBoardObject {
  type: 'circle';
  cx: number;
  cy: number;
  r: number;
  fillColor?: string;
  startAngle?: number;
  endAngle?: number;
  showRadius?: boolean;
  angleMarkTicks?: 0 | 1 | 2 | 3;
}

export interface EllipseObj extends BaseBoardObject {
  type: 'ellipse';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  fillColor?: string;
  showRadius?: boolean;
}

export interface RectangleObj extends BaseBoardObject {
  type: 'rectangle';
  x: number;
  y: number;
  w: number;
  h: number;
  fillColor?: string;
  showDimensions?: boolean;
}

export interface AngleObj extends BaseBoardObject {
  type: 'angle';
  cx: number;
  cy: number;
  r: number;
  startAngle: number;
  endAngle: number;
  showDegrees?: boolean;
}

export interface PolygonObj extends BaseBoardObject {
  type: 'polygon';
  points: Vec2[];
  fillColor?: string;
  showEndpoints?: boolean;
  showEndpointLabels?: boolean;
  vertexLabels?: PointLabelEntry[];
}

export interface DimensionObj extends BaseBoardObject {
  type: 'dimension';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  offset: number;
}

export type TextAlign = 'left' | 'center' | 'right';

export interface TextObj extends BaseBoardObject {
  type: 'text';
  x: number;
  y: number;
  text: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'line-through';
  textAlign?: TextAlign;
  backgroundColor?: string;
  isKatex?: boolean;
  sourceStrokeIds?: string[];
}

export type BgRemovalMode = 'global' | 'edges';

export interface ImageBgRemovalSettings {
  color: string;
  tolerance: number;
  mode: BgRemovalMode;
}

export interface ImageObj extends BaseBoardObject {
  type: 'image';
  x: number;
  y: number;
  imgWidth: number;
  imgHeight: number;
  dataUrl: string;
  originalDataUrl?: string;
  bgRemoval?: ImageBgRemovalSettings;
}

export type BoardObject =
  | PointObj
  | FreehandObj
  | SegmentObj
  | PolylineObj
  | CircleObj
  | EllipseObj
  | RectangleObj
  | AngleObj
  | PolygonObj
  | DimensionObj
  | TextObj
  | ImageObj;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface RulerState {
  visible: boolean;
  x: number;
  y: number;
  angle: number; // radians
  lengthCm: number;
  lockedLengthCm: number | null;
}

export interface TriangleState {
  visible: boolean;
  x: number;
  y: number;
  angle: number; // radians
  sizeCm: number;
}

export interface CompassState {
  visible: boolean;
  cx: number;
  cy: number;
  radiusPx: number;
  angle: number; // radians
}

export interface ProtractorState {
  visible: boolean;
  cx: number;
  cy: number;
  angle: number; // radians
  radiusPx: number;
}

export interface InstrumentsState {
  ruler: RulerState;
  triangle45: TriangleState;
  triangle90: TriangleState;
  compass: CompassState;
  protractor: ProtractorState;
}

export interface ConstructionStep {
  id: string;
  objectId: string;
  label: string;
  timestamp: number;
}

export interface BoardPage {
  id: string;
  name: string;
  objects: BoardObject[];
  background: BackgroundType;
  camera: Camera;
  steps: ConstructionStep[];
}

export interface SnapResult {
  point: Vec2;
  kind: 'grid' | 'endpoint' | 'midpoint' | 'intersection' | 'ruler' | 'none';
  label?: string;
}

// 1 cm = 40 world pixels (at 100% zoom)
export const PX_PER_CM = 40;
export const PX_PER_MM = 4;
