#define SOURCE %d
#define EFFECTS %d

#define SOURCE_TEXTURE_RGBA 1
#define SOURCE_TEXTURE_RGBX 2
#define SOURCE_TEXTURE_EXTERNAL 3

#if !defined(SOURCE) || !defined(EFFECTS)
#error Missing shader preamble
#endif

#if SOURCE == SOURCE_TEXTURE_EXTERNAL
#extension GL_OES_EGL_image_external : require
#endif

#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_texcoord;

#if SOURCE == SOURCE_TEXTURE_EXTERNAL
uniform samplerExternalOES tex;
#elif SOURCE == SOURCE_TEXTURE_RGBA || SOURCE == SOURCE_TEXTURE_RGBX
uniform sampler2D tex;
#endif

uniform float alpha;

#if EFFECTS
uniform vec2 size;
uniform vec2 position;
uniform float radius_top_left;
uniform float radius_top_right;
uniform float radius_bottom_left;
uniform float radius_bottom_right;

// Saturation at each end of a gradient along saturation_dir: 0 is grey, 1
// is the texture as it is, above 1 oversaturates.
uniform vec2 saturation;
uniform vec2 saturation_dir;

uniform vec2 clip_size;
uniform vec2 clip_position;
uniform float clip_radius_top_left;
uniform float clip_radius_top_right;
uniform float clip_radius_bottom_left;
uniform float clip_radius_bottom_right;
#endif

uniform bool discard_transparent;
uniform float ignore_alpha_threshold;

vec4 sample_texture() {
#if SOURCE == SOURCE_TEXTURE_RGBA || SOURCE == SOURCE_TEXTURE_EXTERNAL
	return texture2D(tex, v_texcoord);
#elif SOURCE == SOURCE_TEXTURE_RGBX
	return vec4(texture2D(tex, v_texcoord).rgb, 1.0);
#endif
}

#if EFFECTS
float corner_alpha(vec2 size, vec2 position, bool is_cutout,
		float radius_tl, float radius_tr, float radius_bl, float radius_br);

vec4 saturate_texture(vec4 color) {
	if (saturation.x == 1.0 && saturation.y == 1.0) {
		return color;
	}
	// The same normalised rotation the colour gradients use, so a degree
	// means the same thing in both.
	vec2 unit = (gl_FragCoord.xy - position) / max(size, vec2(1.0)) - 0.5;
	float reach = max(abs(saturation_dir.x) + abs(saturation_dir.y), 0.0001);
	float along = clamp(dot(unit, saturation_dir) / reach + 0.5, 0.0, 1.0);
	float amount = mix(saturation.x, saturation.y, along);
	// Rec. 709 luma, clamped to the alpha: the colour is premultiplied, and
	// oversaturation would otherwise push a channel above it.
	float grey = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
	return vec4(clamp(mix(vec3(grey), color.rgb, amount), vec3(0.0), vec3(color.a)), color.a);
}
#endif

void main() {
	vec4 color = sample_texture();

#if EFFECTS
	float quad_corner_alpha = corner_alpha(
		size - 0.5,
		position + 0.25,
		false,
		radius_top_left,
		radius_top_right,
		radius_bottom_left,
		radius_bottom_right
	);

	// Clipping
	float clip_corner_alpha = corner_alpha(
		clip_size - 1.0,
		clip_position + 0.5,
		true,
		clip_radius_top_left,
		clip_radius_top_right,
		clip_radius_bottom_left,
		clip_radius_bottom_right
	);

	gl_FragColor = saturate_texture(color) * alpha * quad_corner_alpha * clip_corner_alpha;
#else
	gl_FragColor = color * alpha;
#endif

	if (discard_transparent && color.a <= ignore_alpha_threshold) {
		discard;
	}
}
