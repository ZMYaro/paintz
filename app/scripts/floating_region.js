'use strict';

/**
 * Create a new FloatingRegion instance.
 * @param {Object} [options]
 * @param {Boolean} [options.rotatable] - Whether the region should have a rotation handle
 */
function FloatingRegion(options) {
	options = options || {};
	this._x =
		this._y =
		this._width =
		this._height = 0;
	/** @private {Number} The current rotation of the region, in degrees (clockwise) */
	this._rotation = 0;
	this._interactable = true;
	this._showHandles = true;
	this.rotatable = !!options.rotatable;
	
	this.drag;
	
	this.element = document.createElement('div');
	this.element.className = 'floatingRegion';
	this.element.setAttribute('touch-action', 'none');
	
	this._addDragHandles();
	if (this.rotatable) {
		this.element.classList.add('rotatable');
		this._addRotationHandle();
	}
	
	// Use the pointer handlers for tools when the region gets moved or resized.
	this.element.addEventListener('pointerdown', this.handleDragStart.bind(this), false);
}

// Define constants.
/** @constant {Number} How far outside the region it can be clicked to drag, in pixels */
FloatingRegion.prototype.GRABBABLE_MARGIN = 24;
/** @constant {Number} How much to enlarge the outline around its contents (0 = on the outer ring of pixels) */
FloatingRegion.prototype.PADDING = 1;

Object.defineProperties(FloatingRegion.prototype, {
	x: {
		get: function () {
			return this._x;
		},
		set: function (value) {
			this._x = Math.round(value);
			this._updateTransform();
		}
	},
	y: {
		get: function () {
			return this._y;
		},
		set: function (value) {
			this._y = Math.round(value);
			this._updateTransform();
		}
	},
	width: {
		get: function () {
			return this._width;
		},
		set: function (value) {
			this._width = Math.round(value);
			var zoomedWidth = Math.ceil(zoomManager.level * this._width);
			zoomedWidth += (2 * this.PADDING);
			this.element.style.width = zoomedWidth + 'px';
		}
	},
	height: {
		get: function () {
			return this._height;
		},
		set: function (value) {
			this._height = Math.round(value);
			var zoomedHeight = Math.ceil(zoomManager.level * this._height);
			zoomedHeight += (2 * this.PADDING);
			this.element.style.height = zoomedHeight + 'px';
		}
	},
	interactable: {
		get: function () {
			return this._interactable;
		},
		set: function (value) {
			if (value) {
				this.element.style.removeProperty('pointer-events');
			} else {
				this.element.style.pointerEvents = 'none';
			}
			this._interactable = value;
		}
	},
	rotation: {
		get: function () {
			return this._rotation;
		},
		set: function (value) {
			this._rotation = value;
			this._updateTransform();
			if (this._rotationLabel) {
				var displayValue = Math.round(value * 10) / 10;
				this._rotationLabel.textContent = displayValue + '\u00b0';
				this._rotationLabel.style.transform = 'translate(-50%, -50%) rotate(' + (-value) + 'deg)';
			}
		}
	},
	showHandles: {
		get: function () {
			return this._showHandles;
		},
		set: function (value) {
			// For browsers that do not support calling `classList.toggle` with a boolean.
			this.element.classList[value ? 'remove' : 'add']('hideHandles');
			this._showHandles = value;
		}
	}
});

/**
 * @private
 * Create and append drag handle elements for the draggable region.
 */
FloatingRegion.prototype._addDragHandles = function () {
	var boundHandleDragStart = this.handleDragStart.bind(this);
	
	['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(function (direction) {
		var dragHandle = document.createElement('button');
		dragHandle.className = 'resizeHandle resize' + direction.toUpperCase();
		dragHandle.dataset.direction = direction;
		dragHandle.addEventListener('pointerdown', boundHandleDragStart, false);
		this.element.appendChild(dragHandle);
	}, this);
};

/**
 * @private
 * Create and append the rotation handle (with its stem and angle label).
 */
FloatingRegion.prototype._addRotationHandle = function () {
	var stem = document.createElement('div');
	stem.className = 'rotateStem';
	this.element.appendChild(stem);
	
	var rotateHandle = document.createElement('button');
	rotateHandle.className = 'resizeHandle rotateHandle';
	rotateHandle.dataset.direction = 'rotate';
	rotateHandle.title = 'Rotate (Ctrl: 15\u00b0 steps, Ctrl+Shift: 1\u00b0 steps)';
	rotateHandle.addEventListener('pointerdown', this.handleDragStart.bind(this), false);
	this.element.appendChild(rotateHandle);
	
	this._rotationLabel = document.createElement('span');
	this._rotationLabel.className = 'rotateLabel';
	this.element.appendChild(this._rotationLabel);
};

/**
 * @private
 * Update the region's CSS translation to the current x- and y-values.
 */
FloatingRegion.prototype._updateTransform = function () {
	var zoomedX = Math.floor(zoomManager.level * this._x),
		zoomedY = Math.floor(zoomManager.level * this._y);
	zoomedX -= this.PADDING;
	zoomedY -= this.PADDING;
	this.element.style.WebkitTransform =
		this.element.style.MozTransform =
		this.element.style.MsTransform =
		this.element.style.OTransform =
		this.element.style.transform = 'translate(' + zoomedX + 'px, ' + zoomedY + 'px)' +
			(this._rotation ? ' rotate(' + this._rotation + 'deg)' : '');
};

/**
 * @private
 * Handle starting to drag the region or a resize handle.
 * @param {PointerEvent} ev
 */
FloatingRegion.prototype.handleDragStart = function (ev) {
	this.drag = {
		initial: {
			x: this.x,
			y: this.y,
			width: this.width,
			height: this.height,
			centerX: (this.x + (this.width / 2)),
			centerY: (this.y + (this.height / 2))
		},
		pointerStart: {
			x: Math.round(Utils.getCanvasX(ev.pageX) / zoomManager.level),
			y: Math.round(Utils.getCanvasY(ev.pageY) / zoomManager.level),
		},
		// If the drag was started on a resize handle, get the direction;
		// otherwise, the entire region is being dragged.
		type: ev.currentTarget.dataset.direction || 'move'
	};
	if (this.drag.type === 'rotate') {
		this.drag.initial.rotation = this._rotation;
		this.element.classList.add('rotating');
		this.element.style.cursor = 'grabbing';
	} else if (ev.currentTarget.dataset.direction) {
		this.element.style.cursor = ev.currentTarget.dataset.direction + '-resize';
	} else {
		this.element.style.removeProperty('cursor');
	}
	tools._boundPointerDownHandler(ev);
};

/**
 * @private
 * Handle a dragged resize handle being moved.
 * @param {Object} pointerState - The pointer coordinates and button
 */
FloatingRegion.prototype.handleDragMove = function (pointerState) {
	if (!this.drag) {
		return;
	}
	var pointerDelta = {
		x: pointerState.x - this.drag.pointerStart.x,
		y: pointerState.y - this.drag.pointerStart.y
	};
	
	// Handle dragging the rotation handle.
	if (this.drag.type === 'rotate') {
		var dx = pointerState.x - this.drag.initial.centerX,
			dy = pointerState.y - this.drag.initial.centerY;
		if (dx === 0 && dy === 0) {
			return;
		}
		// 0° when the handle points straight up, increasing clockwise.
		var angle = (Math.atan2(dy, dx) * 180 / Math.PI) + 90;
		if (pointerState.ctrlKey && pointerState.shiftKey) {
			// Ctrl+Shift: snap to 1° steps.
			angle = Math.round(angle);
		} else if (pointerState.ctrlKey) {
			// Ctrl: snap to 15° steps.
			angle = Math.round(angle / 15) * 15;
		}
		// Normalize to (-180, 180].
		angle = ((angle % 360) + 360) % 360;
		if (angle > 180) {
			angle -= 360;
		}
		this.rotation = angle;
		return;
	}
	
	// Handle dragging to move the entire selection.
	if (this.drag.type === 'move') {
		this.x = Utils.constrainValue(
			this.drag.initial.x + pointerDelta.x,
			-this.drag.initial.width,
			canvas.width);
		this.y = Utils.constrainValue(
			this.drag.initial.y + pointerDelta.y,
			-this.drag.initial.height,
			canvas.height);
		return;
	}
	
	// Handle horizontal resizing.
	switch (this.drag.type) {
		case 'ne':
		case 'e':
		case 'se':
			pointerDelta.x = Math.max(pointerDelta.x, -this.drag.initial.width + 1);
			this.width = this.drag.initial.width + pointerDelta.x;
			break;
		case 'nw':
		case 'w':
		case 'sw':
			pointerDelta.x = Math.min(pointerDelta.x, this.drag.initial.width - 1);
			this.x = this.drag.initial.x + pointerDelta.x;
			this.width = this.drag.initial.width - pointerDelta.x;
			break;
	}
	// Handle vertical resizing.
	switch (this.drag.type) {
		case 'nw':
		case 'n':
		case 'ne':
			pointerDelta.y = Math.min(pointerDelta.y, this.drag.initial.height - 1);
			this.y = this.drag.initial.y + pointerDelta.y;
			this.height = this.drag.initial.height - pointerDelta.y;
			break;
		case 'se':
		case 's':
		case 'sw':
			pointerDelta.y = Math.max(pointerDelta.y, -this.drag.initial.height + 1);
			this.height = this.drag.initial.height + pointerDelta.y;
			break;
	}
	
	if (this.drag.type !== 'move') {
		if (pointerState.shiftKey && this.drag.type.length === 2) {
			// Maintain original aspect ratio when Shift is held while resizing from a corner.
			var widthDiff = this.width - this.drag.initial.width,
				heightDiff = this.height - this.drag.initial.height;
			if (widthDiff < heightDiff) {
				this.height = Math.max(this.drag.initial.height / this.drag.initial.width * this.width, 1);
				if (this.drag.type.indexOf('n') !== -1) {
					this.y = this.drag.initial.y - (this.height - this.drag.initial.height);
				}
			} else {
				this.width = Math.max(this.drag.initial.width / this.drag.initial.height * this.height, 1);
				if (this.drag.type.indexOf('w') !== -1) {
					this.x = this.drag.initial.x - (this.width - this.drag.initial.width);
				}
			}
		}
		
		if (pointerState.ctrlKey) {
			// Resize around the center when Ctrl is held.
			var widthDiff = this.width - this.drag.initial.width,
				heightDiff = this.height - this.drag.initial.height,
				// Apply the resize amount to both sides of the center.
				newWidth = this.drag.initial.width + (2 * widthDiff),
				newHeight = this.drag.initial.height + (2 * heightDiff),
				// Do not allow shrinking past the center.  If the center
				// is between two pixels, keep a pixel on either side.
				minWidth = 2 - (this.drag.initial.width % 2),
				minHeight = 2 - (this.drag.initial.height % 2);
			this.width = Math.max(newWidth, minWidth);
			this.height = Math.max(newHeight, minHeight);
			this.x = this.drag.initial.centerX - (this.width / 2);
			this.y = this.drag.initial.centerY - (this.height / 2);
		}
	}
};

/**
 * @private
 * Handle a dragged resize handle being released.
 */
FloatingRegion.prototype.handleDragEnd = function () {
	if (!this.drag) {
		return;
	}
	delete this.drag;
	this.element.classList.remove('rotating');
	this.element.style.removeProperty('cursor');
};

/**
 * Show the floating region if it has been hidden.
 */
FloatingRegion.prototype.show = function () {
	this.element.style.removeProperty('visibility');
};

/**
 * Hide the floating region.
 */
FloatingRegion.prototype.hide = function () {
	this.element.style.visibility = 'hidden';
};

/**
 * Append the floating region element to the body.
 */
FloatingRegion.prototype.addToDOM = function () {
	if (!canvasPositioner.contains(this.element)) {
		canvasPositioner.appendChild(this.element);
	}
	this.show();
};

/**
 * Append the floating region element to the body.
 */
FloatingRegion.prototype.removeFromDOM = function () {
	// End any ongoing drag if in progress.
	this.handleDragEnd();
	this.rotation = 0;
	if (canvasPositioner.contains(this.element)) {
		try {
			// Wrapping in a try block because sometimes contains incorrectly returns true for the text tool.
			canvasPositioner.removeChild(this.element);
		} catch (err) {}
	}
};
