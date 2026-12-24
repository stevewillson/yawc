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
    // Sprites move bounds into world coordinates. Keep the vertex extents
    // in local coordinates so collision checks never have to move them back.
    this.minX = Math.min(...this.xpoints);
    this.minY = Math.min(...this.ypoints);
    this.maxX = Math.max(...this.xpoints);
    this.maxY = Math.max(...this.ypoints);
    this.bounds = new Rectangle(
      this.minX, this.minY, this.maxX - this.minX, this.maxY - this.minY,
    );
  }

  // Reject the whole vertex loop only if every translated point is outside
  // on the same axis. Points on the edge still count as contacts.
  hasVertexInside(other, dx, dy) {
    const bounds = other.bounds;
    if (this.maxX + dx < bounds.x || this.minX + dx > bounds.x + bounds.width ||
        this.maxY + dy < bounds.y || this.minY + dy > bounds.y + bounds.height) {
      return false;
    }
    for (let i = 0; i < this.npoints; i++) {
      if (other.contains(this.xpoints[i] + dx, this.ypoints[i] + dy)) return true;
    }
    return false;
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
    // check if the x, y points are inside the rectangle
    if (
      this.bounds.x <= x &&
      this.bounds.x + this.bounds.width >= x &&
      this.bounds.y <= y &&
      this.bounds.y + this.bounds.height >= y
    ) {
      return true;
    }
    return false;
  }
}
