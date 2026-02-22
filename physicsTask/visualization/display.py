"""
PyGame visualization for physics simulations.
"""

from __future__ import annotations

import pygame


class SimulationDisplay:
    """Display physics simulations using PyGame."""

    def __init__(
        self,
        screen_size: int = 600,
        fps: int = 10,
        show_grid: bool = True,
        show_catch_zone: bool = True,
    ):
        """
        Initialize display.

        Args:
            screen_size: Window size in pixels
            fps: Frames per second for playback
            show_grid: Whether to show grid lines
            show_catch_zone: Whether to highlight catch zone
        """
        self.screen_size = screen_size
        self.fps = fps
        self.show_grid = show_grid
        self.show_catch_zone = show_catch_zone

        # Colors
        self.bg_color = (255, 255, 255)
        self.grid_color = (200, 200, 200)
        self.catch_color = (255, 0, 0, 80)  # Semi-transparent red
        self.cube1_color = (200, 0, 0)
        self.cube2_color = (0, 0, 200)

    def display_run(
        self,
        cube1_positions: list[list[float]],
        cube2_positions: list[list[float]],
        cube1_diameter: float = 0.2,
        cube2_diameter: float = 0.2,
        title: str = "Physics Simulation",
    ):
        """
        Display a single simulation run.

        Args:
            cube1_positions: Position history for object 1
            cube2_positions: Position history for object 2
            cube1_diameter: Diameter of object 1
            cube2_diameter: Diameter of object 2
            title: Window title
        """
        pygame.init()
        screen = pygame.display.set_mode((self.screen_size, self.screen_size))
        pygame.display.set_caption(title)
        clock = pygame.time.Clock()
        font = pygame.font.SysFont(None, 24)

        # Calculate radii in pixels
        cube1_radius = int(cube1_diameter * self.screen_size / 2)
        cube2_radius = int(cube2_diameter * self.screen_size / 2)

        # Catch zone thickness
        catch_thickness = int(0.2 * self.screen_size)

        # Main display loop
        frame_idx = 0
        paused = False
        running = True

        while running and frame_idx < len(cube1_positions):
            # Handle events
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    running = False
                elif event.type == pygame.KEYDOWN:
                    if event.key == pygame.K_SPACE:
                        paused = not paused
                    elif event.key == pygame.K_ESCAPE:
                        running = False
                    elif event.key == pygame.K_LEFT and frame_idx > 0:
                        frame_idx -= 1
                    elif (
                        event.key == pygame.K_RIGHT
                        and frame_idx < len(cube1_positions) - 1
                    ):
                        frame_idx += 1

            if not paused and frame_idx < len(cube1_positions) - 1:
                frame_idx += 1

            # Clear screen
            screen.fill(self.bg_color)

            # Draw catch zone
            if self.show_catch_zone:
                catch_surface = pygame.Surface(
                    (self.screen_size, catch_thickness), pygame.SRCALPHA
                )
                catch_surface.fill(self.catch_color)
                screen.blit(catch_surface, (0, 0))

            # Draw grid
            if self.show_grid:
                grid_interval = 50
                for line_pos in range(0, self.screen_size, grid_interval):
                    pygame.draw.line(
                        screen,
                        self.grid_color,
                        (0, line_pos),
                        (self.screen_size, line_pos),
                    )
                    pygame.draw.line(
                        screen,
                        self.grid_color,
                        (line_pos, 0),
                        (line_pos, self.screen_size),
                    )

            # Convert positions and draw objects
            # Handle centered coordinates ([-0.5, 0.5] -> [0, screen_size])
            pos1 = cube1_positions[frame_idx]
            pos2 = cube2_positions[frame_idx]

            # Skip if NaN (occluded)
            if pos1[0] != pos1[0] or pos2[0] != pos2[0]:  # NaN check
                frame_text = font.render(
                    f"Frame: {frame_idx} (OCCLUDED)", True, (0, 0, 0)
                )
            else:
                # Convert from centered coords to screen coords
                x1 = int((pos1[0] + 0.5) * self.screen_size)
                y1 = int((0.5 - pos1[1]) * self.screen_size)
                x2 = int((pos2[0] + 0.5) * self.screen_size)
                y2 = int((0.5 - pos2[1]) * self.screen_size)

                pygame.draw.circle(screen, self.cube1_color, (x1, y1), cube1_radius)
                pygame.draw.circle(screen, self.cube2_color, (x2, y2), cube2_radius)

                frame_text = font.render(f"Frame: {frame_idx}", True, (0, 0, 0))

            # Display frame counter and controls
            screen.blit(frame_text, (10, 10))

            controls_text = font.render(
                "Space: Pause | Arrows: Step | Esc: Exit", True, (100, 100, 100)
            )
            screen.blit(controls_text, (10, self.screen_size - 30))

            if paused:
                pause_text = font.render("PAUSED", True, (255, 0, 0))
                screen.blit(pause_text, (self.screen_size // 2 - 30, 10))

            pygame.display.flip()
            clock.tick(self.fps)

        pygame.quit()

    def display_batch(self, batch_results: list[dict], interactive: bool = True):
        """
        Display multiple simulation runs.

        Args:
            batch_results: List of result dictionaries from ExperimentRunner
            interactive: Whether to wait for user input between runs
        """
        for i, run in enumerate(batch_results):
            print(f"Displaying run {run.get('run_index', i)} of {len(batch_results)}")

            # Get positions (handle both violating and aligned)
            if "A_pos" in run:
                cube1_pos = run["A_pos"]
                cube2_pos = run["B_pos"]
            else:
                continue

            # Display title with conditions
            conditions = run.get("physics_conditions", {})
            title = f"Run {run.get('run_index', i)}"
            if conditions:
                title += f" | Egress: {conditions.get('egress', 0)}°"
                title += f" | Mass: {conditions.get('mass', 1)}"

            self.display_run(cube1_pos, cube2_pos, title=title)

            if interactive:
                response = input("Press Enter for next run, 'q' to quit: ")
                if response.lower() == "q":
                    break


def run_pygame_simulation(
    cube1_positions: list[list[float]],
    cube2_positions: list[list[float]],
    cube1_diameter: float = 0.2,
    cube2_diameter: float = 0.2,
):
    """
    Legacy function for backward compatibility.

    Args:
        cube1_positions: Position history for object 1
        cube2_positions: Position history for object 2
        cube1_diameter: Diameter of object 1
        cube2_diameter: Diameter of object 2
    """
    display = SimulationDisplay()
    display.display_run(
        cube1_positions, cube2_positions, cube1_diameter, cube2_diameter
    )
