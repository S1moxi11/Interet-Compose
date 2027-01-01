"""Les trois voitures du joueur, l'avant à gauche."""

import math

from studio import box, cut, cylinder, loft, shoot, smooth_outline

# Tout est en mètres ; x va de l'avant (négatif) à l'arrière, z part du sol.
CARS = {
    # Petite, haute et ronde.
    "car-city": dict(
        paint="light",
        half_width=0.82,
        body=[(-1.72, 0.28), (-1.78, 0.62), (-1.62, 0.86), (-0.95, 1.0), (1.35, 1.02), (1.68, 0.9), (1.74, 0.5), (1.66, 0.26)],
        cabin=[(-1.0, 0.9), (-0.42, 1.52), (0.95, 1.55), (1.46, 1.32), (1.55, 0.9)],
        roof=[(-0.62, 1.42), (-0.4, 1.555), (0.95, 1.585), (1.42, 1.42), (1.3, 1.34), (-0.5, 1.36)],
        wheels=(-1.12, 1.12),
        radius=0.335,
        lamp=(-1.66, 0.74, "round"),
        stripe="emerald",
        spokes=5,
    ),
    # Trois volumes, de la place pour tout.
    "car-sedan": dict(
        paint="stone",
        half_width=0.9,
        body=[(-2.32, 0.28), (-2.38, 0.6), (-2.24, 0.8), (-1.2, 0.95), (1.5, 0.98), (2.24, 0.96), (2.34, 0.62), (2.28, 0.27)],
        cabin=[(-1.18, 0.86), (-0.42, 1.4), (0.78, 1.43), (1.52, 1.0), (1.6, 0.86)],
        roof=[(-0.56, 1.32), (-0.38, 1.435), (0.78, 1.465), (1.1, 1.3), (0.95, 1.27), (-0.45, 1.27)],
        wheels=(-1.45, 1.42),
        radius=0.345,
        lamp=(-2.2, 0.69, "wide"),
        stripe=None,
        spokes=5,
    ),
    # Basse, longue, le toit qui file jusqu'à l'arrière.
    "car-premium": dict(
        paint="anthracite",
        half_width=0.97,
        body=[(-2.42, 0.24), (-2.48, 0.5), (-2.3, 0.7), (-1.35, 0.86), (0.4, 0.9), (1.7, 0.96), (2.34, 0.9), (2.42, 0.56), (2.32, 0.24)],
        cabin=[(-1.05, 0.78), (-0.12, 1.28), (0.72, 1.31), (1.75, 1.0), (2.0, 0.8)],
        roof=[(-0.2, 1.22), (-0.05, 1.315), (0.74, 1.342), (1.9, 1.0), (1.72, 0.93), (0.7, 1.2), (-0.1, 1.17)],
        wheels=(-1.5, 1.5),
        radius=0.375,
        lamp=(-2.3, 0.6, "line"),
        stripe="emerald",
        spokes=10,
    ),
}


def add_wheel(x, y, radius, spokes):
    side = -1 if y < 0 else 1
    cylinder("black", (x, y, radius), radius, 0.23, axis="y", bevel=0.045)
    cylinder("metal", (x, y + side * 0.075, radius), radius * 0.68, 0.1, axis="y", bevel=0.012)
    cylinder("anthracite", (x, y + side * 0.115, radius), radius * 0.58, 0.03, axis="y", bevel=0.004)
    for index in range(spokes):
        angle = index / spokes * 360
        spoke = box("metal", (x, y + side * 0.128, radius), (radius * (0.06 if spokes > 5 else 0.13), 0.03, radius * 0.6), 0.008)
        spoke.rotation_euler.y = math.radians(angle)
        reach = radius * 0.3
        spoke.location.x += math.sin(math.radians(angle)) * reach
        spoke.location.z += math.cos(math.radians(angle)) * reach
    cylinder("metal", (x, y + side * 0.14, radius), radius * 0.14, 0.03, axis="y", bevel=0.008)


def build_car(paint, half_width, body, cabin, roof, wheels, radius, lamp, stripe, spokes):
    length = max(x for x, _ in body)
    belt = min(z for _, z in cabin)
    top = max(z for _, z in cabin)

    def round_ends(x, t, z):
        # Vus de dessus, l'avant et l'arrière s'arrondissent ; les flancs se creusent en bas.
        nose = 1 - 0.1 * abs(t) ** 3.2 * (abs(x) / length) ** 2
        flank = 1 - 0.05 * max(0, 0.5 - z)
        return x * nose, t * flank, z

    def lean_in(x, t, z):
        # Les vitres se penchent vers l'intérieur, et le pare-brise est bombé.
        lean = 1 - 0.24 * max(0, (z - belt) / (top - belt))
        return x * (1 - 0.05 * abs(t) ** 3), t * lean, z

    shell = loft(paint, smooth_outline(body), half_width, round_ends, bevel=0.07)
    for x in wheels:
        for side in (-1, 1):
            cut(shell, cylinder("black", (x, side * half_width, radius), radius * 1.17, 0.62, axis="y", bevel=0))
            add_wheel(x, side * (half_width - 0.13), radius, spokes)
    # Dessous sombre, pour que la voiture ne semble pas creuse.
    box("black", (0, 0, 0.36), (length * 1.75, half_width * 1.5, 0.28), 0.05)

    loft("glass", smooth_outline(cabin, 2), half_width * 0.93, lean_in, bevel=0.03)
    loft(paint, smooth_outline(roof, 2), half_width * 0.95, lean_in, bevel=0.02)

    lamp_x, lamp_z, kind = lamp
    for side in (-1, 1):
        if kind == "round":
            cylinder("metal", (lamp_x + 0.01, side * half_width * 0.66, lamp_z), 0.15, 0.14, axis="x", bevel=0.03)
            cylinder("lamp", (lamp_x - 0.05, side * half_width * 0.66, lamp_z), 0.115, 0.06, axis="x", bevel=0.02)
        elif kind == "wide":
            box("lamp", (lamp_x - 0.05, side * half_width * 0.68, lamp_z), (0.16, 0.42, 0.1), 0.04, rotation=side * 14)
        else:
            box("lamp", (lamp_x - 0.05, side * half_width * 0.62, lamp_z), (0.14, 0.52, 0.045), 0.02, rotation=side * 14)
        # Rétroviseurs.
        mirror_x = cabin[0][0] + 0.26
        box(paint, (mirror_x, side * (half_width + 0.07), belt + 0.13), (0.13, 0.2, 0.13), 0.05)
    # Calandre et plaque.
    front = min(x for x, _ in body)
    box("black", (front + 0.07, 0, 0.42), (0.16, half_width * 1.15, 0.13), 0.05)
    box("light", (front, 0, 0.42), (0.05, 0.42, 0.09), 0.015)
    # Bas de caisse, et un filet de couleur le long des flancs.
    middle = sum(wheels) / 2
    span = wheels[1] - wheels[0] - radius * 2.6
    for side in (-1, 1):
        box("black", (middle, side * half_width * 0.985, 0.29), (span, 0.05, 0.09), 0.02)
        if stripe:
            box(stripe, (middle, side * half_width, 0.385), (span, 0.02, 0.028), 0.008)
        # Poignées.
        box("metal" if paint != "anthracite" else "shade", (0.42, side * half_width, belt - 0.03), (0.2, 0.03, 0.028), 0.01)


def render_car(name, path):
    build_car(**CARS[name])
    shoot(path, (640, 400), azimuth=34, elevation=15, margin=1.1)
