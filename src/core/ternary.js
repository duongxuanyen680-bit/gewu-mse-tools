// 三元相图的公开接口。实现按层分在 ternary-*.js：几何 → 模型 → 相区 → 立体 → 垂直截面 → 杠杆与冷却 → 标注 → 配色，
// 只许下层被上层引用。模块和测试只从这里取。
export { barycentric, boundaryControl, collinear, compositionGrid, compositionOnFixedB, contains, freedom, fromXY, interior, isConvex, labelClearance, lever, mix, polygonArea, sectionPreset, snapPercent, toXY, weightsFromPercent } from './ternary-geometry.js';
export { INSOL_DEFAULT, LIM_DEFAULT, MODELS, getModelTempBounds, getModelTemps, isDefaultTemps, modelById, resetModelTemps, setModelTemps, temperatureSpec } from './ternary-models.js';
export { featureMarks, horizontal, regionAt, sectionCell, volumeSampleKnots } from './ternary-regions.js';
export { formatVolumeTemperature, legendTitle, limitedSolidusRidges, liquidArcs, liquidFanTies, phaseVolumes, shells, volumeTemperatureSpan } from './ternary-volumes.js';
export { legendNamesFor, sectionLabelBox, sectionLabels, spaceFrameLines, spaceSelection, verticalLegend, verticalPlaneLines, verticalSection, verticalTrace } from './ternary-vertical.js';
export { amounts, coolStages, isotherms, tieLines } from './ternary-amounts.js';
export { SPACE_BOTTOM_ANCHOR, captionPixelWidth, isothermCaptions, labelSites, pickClearSite, segmentHitsBox } from './ternary-labels.js';
export { TERNARY_ALPHA, TERNARY_GRID, TERNARY_INK, TERNARY_PAINT, TERNARY_STAGE, labelTemperature, pickLegendLine, sectionLineStyle, ternaryFill, verticalPlaneColor } from './ternary-style.js';
