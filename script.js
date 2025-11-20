// Canvas setup
const canvas = document.getElementById("trafficCanvas");
const ctx = canvas.getContext("2d");

// A fixed time step for the simulation in HOURS for consistent physics.
const SIMULATION_TIMESTEP_H = 0.002;

// Set canvas size
function resizeCanvas() {
	canvas.width = canvas.offsetWidth;
	canvas.height = canvas.offsetHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// Simulation parameters
let params = {
	initialDensity: 0.3,
	maxSpeed: 100, // km/h
	maxDensity: 200, // cars/km (for flow display)
	roadLength: 10, // km
};

// Grid for PDE simulation
let gridSize = 200;
let density = new Array(gridSize);
let newDensity = new Array(gridSize);
let cars = [];

// Simulation state
let time = 0; // Simulation time in hours
let isRunning = false;
let animationId = null;

// Car class
class Car {
	constructor(position, lane) {
		this.position = position; // 0 to 1 (fraction of road)
		this.lane = lane;
		this.speed = 0; // km/h
	}

	update(dt_hours) {
		const gridIndex = Math.floor(this.position * gridSize) % gridSize;
		const rho = density[gridIndex];
		this.speed = velocity(rho);

		const positionDelta = (this.speed / params.roadLength) * dt_hours;
		this.position += positionDelta;

		if (this.position > 1) this.position -= 1;
	}
}

// Initialize density array with a uniform value
function initializeDensity() {
	for (let i = 0; i < gridSize; i++) {
		density[i] = params.initialDensity;
	}
}

// Initialize cars
function initializeCars() {
	cars = [];
	const numCars = Math.floor(params.initialDensity * 250);
	console.log(
		`Initializing ${numCars} cars for density ${params.initialDensity}`,
	);

	for (let i = 0; i < numCars; i++) {
		const position = Math.random();
		const lane = Math.floor(Math.random() * 3) - 1;
		cars.push(new Car(position, lane));
	}
}

// Greenshields model: v = vmax * (1 - rho)
function velocity(rho) {
	return params.maxSpeed * (1 - rho);
}

// Flow: q = rho * v
function flow(rho) {
	return rho * velocity(rho);
}

// Numerical flux (Godunov scheme) - robust implementation
function numericalFlux(rhoL, rhoR) {
	const s = 0.5; // Critical density where flow is max
	const flowL = flow(rhoL);
	const flowR = flow(rhoR);

	if (rhoL <= rhoR) {
		if (rhoL >= s) return flowR;
		if (rhoR <= s) return flowL;
		return flow(s);
	} else {
		// rhoL > rhoR (shock wave)
		const shockSpeed = (flowR - flowL) / (rhoR - rhoL);
		if (shockSpeed >= 0) {
			return flowL;
		} else {
			return flowR;
		}
	}
}

// Update density using finite volume method
function updateDensity(dt_hours) {
	const dx = params.roadLength / gridSize;
	const dt_dx_ratio = dt_hours / dx;

	for (let i = 0; i < gridSize; i++) {
		const iLeft = (i - 1 + gridSize) % gridSize;
		// =========================================================
		// THIS IS THE CRITICAL FIX - Defining iRight
		const iRight = (i + 1) % gridSize;
		// =========================================================

		const fluxLeft = numericalFlux(density[iLeft], density[i]);
		const fluxRight = numericalFlux(density[i], density[iRight]); // This line now works

		newDensity[i] = density[i] - dt_dx_ratio * (fluxRight - fluxLeft);
		newDensity[i] = Math.max(0.01, Math.min(0.99, newDensity[i]));
	}
	[density, newDensity] = [newDensity, density];
}

// Main animation loop
function animate() {
	if (!isRunning) return;

	const dt = SIMULATION_TIMESTEP_H;

	updateDensity(dt);
	for (let car of cars) {
		car.update(dt);
	}
	time += dt;

	if (cars.length > 0 && Math.random() < 0.02) {
		const car0 = cars[0];
		console.log(
			`Car 0 | Speed: ${car0.speed.toFixed(1)} km/h | Position: ${car0.position.toFixed(3)}`,
		);
	}

	draw();
	calculateStats();
	animationId = requestAnimationFrame(animate);
}

// --- Drawing and UI Functions ---

function draw() {
	const width = canvas.width;
	const height = canvas.height;
	ctx.fillStyle = "#1a1a1a";
	ctx.fillRect(0, 0, width, height);

	const cellWidth = width / gridSize;
	for (let i = 0; i < gridSize; i++) {
		ctx.fillStyle = getDensityColor(density[i], 0.4);
		ctx.fillRect(i * cellWidth, 0, cellWidth + 1, height);
	}

	const roadY = height / 2;
	const roadHeight = height * 0.6;
	ctx.fillStyle = "#2a2a2a";
	ctx.fillRect(0, roadY - roadHeight / 2, width, roadHeight);

	ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
	ctx.lineWidth = 2;
	ctx.setLineDash([20, 15]);
	for (let i = 0; i < 2; i++) {
		const y = roadY - roadHeight / 3 + (i * roadHeight) / 3;
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(width, y);
		ctx.stroke();
	}
	ctx.setLineDash([]);
	drawCars();
}

function getDensityColor(rho, alpha = 1) {
	const hue = (1 - rho) * 120; // Green (120) to Red (0)
	return `hsla(${hue}, 80%, 40%, ${alpha})`;
}

function drawCars() {
	const width = canvas.width;
	const height = canvas.height;
	const roadY = height / 2;
	const laneHeight = height * 0.15;
	for (let car of cars) {
		const x = car.position * width;
		const y = roadY + car.lane * laneHeight;
		const speedRatio = car.speed / params.maxSpeed;
		const hue = speedRatio * 120;
		ctx.fillStyle = `hsl(${hue}, 80%, 50%)`;
		ctx.fillRect(x - 8, y - 4, 16, 8);
	}
}

function calculateStats() {
	let totalFlow = 0;
	let totalSpeed = 0;
	for (let i = 0; i < gridSize; i++) {
		totalFlow += flow(density[i]);
		totalSpeed += velocity(density[i]);
	}
	const avgFlow = (totalFlow / gridSize) * params.maxDensity;
	const avgSpeed = totalSpeed / gridSize;
	document.getElementById("timeDisplay").textContent = time.toFixed(2);
	document.getElementById("flowDisplay").textContent = Math.round(avgFlow);
	document.getElementById("speedDisplay").textContent = Math.round(avgSpeed);
}

// --- Event Listeners ---
document.getElementById("density").addEventListener("input", (e) => {
	params.initialDensity = parseFloat(e.target.value);
	document.getElementById("densityValue").textContent = e.target.value;
	if (!isRunning) resetBtn.click();
});

document.getElementById("maxSpeed").addEventListener("input", (e) => {
	params.maxSpeed = parseFloat(e.target.value);
	document.getElementById("maxSpeedValue").textContent = e.target.value;
	if (!isRunning) resetBtn.click();
});

document.getElementById("startBtn").addEventListener("click", () => {
	if (!isRunning) {
		console.log("--- STARTING SIMULATION ---");
		console.log("Initial Params:", params);
		isRunning = true;
		animate();
	}
});

document.getElementById("pauseBtn").addEventListener("click", () => {
	console.log("--- PAUSING SIMULATION ---");
	isRunning = false;
	if (animationId) cancelAnimationFrame(animationId);
});

const resetBtn = document.getElementById("resetBtn");
resetBtn.addEventListener("click", () => {
	console.log("--- RESETTING SIMULATION ---");
	isRunning = false;
	if (animationId) cancelAnimationFrame(animationId);
	animationId = null;
	time = 0;
	initializeDensity();
	initializeCars();
	draw();
	calculateStats();
});

// --- Initial Setup ---
resetBtn.click();
