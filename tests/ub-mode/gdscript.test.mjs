import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gdscript } from '../../.opencode/skills/ub-mode/scripts/lib/stacks/gdscript.mjs';
import { runCrap } from '../../.opencode/skills/ub-mode/scripts/lib/run-crap.mjs';
import { capture, fixture } from './helpers.mjs';

const SOURCE = `extends Node
class_name CarMotor

const NOTE = """if this and that
or else"""  # if

func _ready() -> void:
	var parent := get_parent() as RaycastCar
	if parent:
		parent.motor = self

func next_sub_gear(current: int, abs_speed: float) -> int:
	if gear == GearEnum.PARK:
		return current
	if current < gear_max_speeds.size() - 1 \\
		and abs_speed > gear_max_speeds[current] * gear_upshift_perc[current] \\
		and not gear == GearEnum.BACKWARD:
		return current + 1
	if current > 0 and abs_speed < gear_max_speeds[current - 1] * 0.7:
		return current - 1
	return current

func switch_gear(next_gear:GearEnum) -> void:
	match next_gear:
		GearEnum.FORWARD: if gear == GearEnum.NEUTRAL: gear = next_gear
		GearEnum.NEUTRAL, GearEnum.PARK: gear = GearEnum.NEUTRAL
		_: print("while")

func calc_drive_force(
	motor_strength: float,
	speed_limit: float = INF) -> Vector3:

		var abs_speed := absf(motor_strength)
		if abs_speed >= speed_limit:
			return Vector3.ZERO
		return Vector3.ONE

func _ready_lambda() -> void:
	GameState.game_mode.subscribe(
		func(mode):
			if mode == 1:
				Input.mouse_mode = 2
	).dispose_with(self)
	var label = "a" if _ready_lambda else "b"

static func clamp_speed(v: float) -> float: return v if v > 0 else 0.0

class Wheel:
	var grip = 1.0

	func spin(force: float) -> float:
		for i in range(3):
			force *= grip
		return force

var after := 1
`;

const lines = SOURCE.split('\n');
const lineOf = (text) => lines.findIndex((l) => l.includes(text)) + 1;

test('finds functions by indentation, across continued lines and lambdas', () => {
  assert.deepEqual(
    gdscript.functions(SOURCE).map((f) => [f.name, f.startLine, f.endLine]),
    [
      ['_ready', lineOf('func _ready()'), lineOf('parent.motor = self')],
      ['next_sub_gear', lineOf('func next_sub_gear'), lineOf('func switch_gear') - 2],
      ['switch_gear', lineOf('func switch_gear'), lineOf('_: print')],
      ['calc_drive_force', lineOf('func calc_drive_force'), lineOf('return Vector3.ONE')],
      ['_ready_lambda', lineOf('func _ready_lambda'), lineOf('var label')],
      ['clamp_speed', lineOf('static func clamp_speed'), lineOf('static func clamp_speed')],
      ['Wheel.spin', lineOf('func spin'), lineOf('return force')],
    ],
  );
});

test('counts branches, logical operators and match patterns, not strings or comments', () => {
  assert.deepEqual(
    gdscript.functions(SOURCE).map((f) => [f.name, f.complexity]),
    [
      ['_ready', 2],
      ['next_sub_gear', 7],
      ['switch_gear', 4],
      ['calc_drive_force', 2],
      ['_ready_lambda', 3],
      ['clamp_speed', 2],
      ['Wheel.spin', 2],
    ],
  );
});

test('reads unfinished code up to its end without failing', () => {
  const src = 'func f(a):\n\tvar s = "open\n\tif a:\n\t\tmatch a:\n';
  assert.deepEqual(
    gdscript.functions(src).map((f) => [f.name, f.startLine, f.endLine, f.complexity]),
    [['f', 1, 4, 2]],
  );
  assert.deepEqual(gdscript.functions('func g():\n\tvar s = "open').map((f) => [f.name, f.endLine]), [['g', 2]]);
});

test('reports every function as uncovered and skips addons and tests', async () => {
  const root = fixture({
    'src/car.gd': 'func drive(x):\n\tif x and x > 1:\n\t\treturn 1\n\treturn 0\n',
    'addons/lib/lib.gd': 'func vendored(x):\n\tif x or x:\n\t\treturn 1\n',
    'tests/car_test.gd': 'func test_drive():\n\tif true:\n\t\tpass\n',
  });
  const io = capture();
  const code = await runCrap(['--stack', 'gdscript', '--root', root, '--all'], io);
  assert.equal(code, 2);
  assert.match(io.out, /^12\.0\s+3\s+none\s+drive\s+src\/car\.gd:1$/m);
  assert.doesNotMatch(io.out, /vendored|test_drive|running/);
  assert.match(io.out, /crap: 1 of 1 functions at or above 10 \(1 files, stack gdscript\)/);
});
