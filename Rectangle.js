export class Rectangle {
  constructor(x = 0, y = 0, width = 0, height = 0) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  setBounds(x, y, width, height) {
    this.setLocation(x, y);
    this.setDimensions(width, height);
  }

  setLocation(x, y) {
    this.x = x;
    this.y = y;
  }

  setDimensions(width, height) {
    this.width = width;
    this.height = height;
  }

  reshape(x, y, width, height) {
    this.setLocation(x, y);
    this.setDimensions(width, height);
  }

  // Overlap on both axes includes crossing rectangles and touching edges.
  intersects(other) {
    return this.x <= other.x + other.width && other.x <= this.x + this.width &&
      this.y <= other.y + other.height && other.y <= this.y + this.height;
  }

  contains(x, y) {
    // check if the x, y points are inside the rectangle
    if (
      this.x <= x &&
      this.x + this.width >= x &&
      this.y <= y &&
      this.y + this.height >= y
    ) {
      return true;
    }
    return false;
  }
}
