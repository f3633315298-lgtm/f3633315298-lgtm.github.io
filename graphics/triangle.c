#include <stdio.h>
#include <stdlib.h>

typedef struct { double x, y; } Point;
enum { width = 128, height = 128 };

static double edge(Point a, Point b, Point p) {
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

int main(int argc, char **argv) {
    const Point a = {16, 100}, b = {64, 16}, c = {112, 100};
    const double area = edge(a, b, c);
    const char *output = argc > 1 ? argv[1] : "triangle.ppm";
    FILE *image = fopen(output, "wb");
    if (!image) { perror(output); return EXIT_FAILURE; }
    fprintf(image, "P6\n%d %d\n255\n", width, height);
    for (int y = 0; y < height; ++y) {
        for (int x = 0; x < width; ++x) {
            const Point p = {x + 0.5, y + 0.5};
            const double wa = edge(b, c, p) / area;
            const double wb = edge(c, a, p) / area;
            const double wc = edge(a, b, p) / area;
            unsigned char rgb[3] = {20, 23, 28};
            if (wa >= 0 && wb >= 0 && wc >= 0) {
                rgb[0] = (unsigned char)(255 * wa + 0.5);
                rgb[1] = (unsigned char)(255 * wb + 0.5);
                rgb[2] = (unsigned char)(255 * wc + 0.5);
            }
            if (fwrite(rgb, 1, 3, image) != 3) { fclose(image); return EXIT_FAILURE; }
        }
    }
    return fclose(image) == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}

