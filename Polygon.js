import { Rectangle } from "./Rectangle.js";

export class Polygon {
  constructor(xpoints = [], ypoints = [], npoints = 0) {
    this.xpoints = xpoints;
    this.ypoints = ypoints;
    this.npoints = npoints;
    this.updateBounds();
  }

  copyPolygon() {
    return new Polygon(this.xpoints, this.ypoints, this.npoints);
  }

  updateBounds() {
    // Polygon coordinates stay local, even when the sprite moves.
    this.minX = Math.min(...this.xpoints);
    this.minY = Math.min(...this.ypoints);
    this.maxX = Math.max(...this.xpoints);
    this.maxY = Math.max(...this.ypoints);
    this.bounds = new Rectangle(
      this.minX, this.minY, this.maxX - this.minX, this.maxY - this.minY,
    );
  }

  addPoint(xval, yval) {
    this.xpoints.push(xval);
    this.ypoints.push(yval);
    this.npoints++;
    this.updateBounds();
  }

  drawPolygon(context, color = null) {
    if (color != null) {
      context.strokeStyle = color;
    }
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(this.xpoints[0], this.ypoints[0]);
    for (let i = 1; i < this.npoints; i++) {
      context.lineTo(this.xpoints[i], this.ypoints[i]);
    }
    context.closePath();
    context.stroke();
  }

  contains(x, y) {
    if (!this.bounds.contains(x, y)) return false;
    // Cast a horizontal ray. A half-open vertical interval counts a shared
    // vertex once. Points exactly on an edge count as hits.
    let inside = false;
    for (let i = 0, j = this.npoints - 1; i < this.npoints; j = i++) {
      const ax = this.xpoints[j], ay = this.ypoints[j];
      const bx = this.xpoints[i], by = this.ypoints[i];
      const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (cross === 0 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx) &&
          y >= Math.min(ay, by) && y <= Math.max(ay, by)) return true;
      if ((ay > y) !== (by > y) && (cross > 0) === (by > ay)) inside = !inside;
    }
    return inside;
  }

  crossesEdge(ax, ay, bx, by) {
    for (let i = 0, j = this.npoints - 1; i < this.npoints; j = i++) {
      if (segmentsIntersect(ax, ay, bx, by,
        this.xpoints[j], this.ypoints[j], this.xpoints[i], this.ypoints[i])) return true;
    }
    return false;
  }

  // Translate the other shape into this polygon's local coordinates.
  intersectsPolygon(other, dx, dy) {
    if (other.maxX + dx < this.minX || other.minX + dx > this.maxX ||
        other.maxY + dy < this.minY || other.minY + dy > this.maxY) return false;
    // With no edge crossing, overlap requires one shape to contain the other.
    if (this.contains(other.xpoints[0] + dx, other.ypoints[0] + dy) ||
        other.contains(this.xpoints[0] - dx, this.ypoints[0] - dy)) return true;
    for (let i = 0, j = other.npoints - 1; i < other.npoints; j = i++) {
      if (this.crossesEdge(other.xpoints[j] + dx, other.ypoints[j] + dy,
        other.xpoints[i] + dx, other.ypoints[i] + dy)) return true;
    }
    return false;
  }

  intersectsRect(rect, x, y) {
    const left = rect.x - x, top = rect.y - y;
    const right = left + rect.width, bottom = top + rect.height;
    if (right < this.minX || left > this.maxX || bottom < this.minY || top > this.maxY) {
      return false;
    }
    return rect.contains(this.xpoints[0] + x, this.ypoints[0] + y) ||
      this.contains(left, top) ||
      this.crossesEdge(left, top, right, top) ||
      this.crossesEdge(right, top, right, bottom) ||
      this.crossesEdge(right, bottom, left, bottom) ||
      this.crossesEdge(left, bottom, left, top);
  }
}

// Reject separated extents first, including disjoint collinear segments.
// Each segment must then straddle the line through the other segment.
function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  if (Math.max(ax, bx) < Math.min(cx, dx) || Math.max(cx, dx) < Math.min(ax, bx) ||
      Math.max(ay, by) < Math.min(cy, dy) || Math.max(cy, dy) < Math.min(ay, by)) return false;
  const c = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const a = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const b = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return c * d <= 0 && a * b <= 0;
}
