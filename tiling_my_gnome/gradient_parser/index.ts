/**
 * GradientParser — reads and writes border gradients in Hyprland's syntax:
 *
 *   rgba(33ccffee) rgba(00ff99ee) 45deg
 *   rgb(ff0000) #00ff00 0xff0000ff rgba(255, 0, 0, 0.5) 90deg
 *
 * Angle: 0deg runs left → right, 90deg runs top → bottom.
 */

/** A color with every channel in the 0..1 range. */
export interface Rgba {
    readonly red: number;
    readonly green: number;
    readonly blue: number;
    readonly alpha: number;
}

/** Colors spread evenly along a line rotated by `angle` degrees. */
export interface Gradient {
    readonly colors: readonly Rgba[];
    readonly angle: number;
}

/** Safe to show verbatim: the user typed something that is not a gradient. */
export class InvalidGradientError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'InvalidGradientError';
    }
}

const MAX_COLORS = 10;
const TOKEN = /rgba?\([^)]*\)|0x[0-9a-fA-F]{8}|#[0-9a-fA-F]{3,8}|-?\d+(?:\.\d+)?deg|\S+/g;

export class GradientParser {
    parse(text: string): Gradient {
        const tokens = text.trim().match(TOKEN) ?? [];
        const colors: Rgba[] = [];
        let angle = 0;

        for (const token of tokens) {
            if (token.endsWith('deg')) {
                angle = Number.parseFloat(token);
                continue;
            }
            colors.push(this.parseColor(token));
        }

        if (colors.length === 0)
            throw new InvalidGradientError('O gradiente precisa de pelo menos uma cor.');
        if (colors.length > MAX_COLORS)
            throw new InvalidGradientError(`O gradiente aceita no máximo ${MAX_COLORS} cores.`);

        return { colors, angle: this.normalizeAngle(angle) };
    }

    format(gradient: Gradient): string {
        const colors = gradient.colors.map(color => `rgba(${this.toHex(color)})`);
        const angle = Math.round(this.normalizeAngle(gradient.angle));
        return gradient.colors.length > 1 ? `${colors.join(' ')} ${angle}deg` : colors.join(' ');
    }

    toHex(color: Rgba): string {
        return [color.red, color.green, color.blue, color.alpha]
            .map(channel => Math.round(this.clamp(channel) * 255).toString(16).padStart(2, '0'))
            .join('');
    }

    private parseColor(token: string): Rgba {
        const lower = token.toLowerCase();

        const functional = /^(rgba?)\((.*)\)$/.exec(lower);
        if (functional) {
            const body = (functional[2] ?? '').trim();
            if (body.includes(','))
                return this.parseDecimalChannels(body, token);
            return this.parseHex(body, token, functional[1] === 'rgba' ? 8 : 6);
        }
        if (lower.startsWith('0x')) {
            // Hyprland legacy form: 0xAARRGGBB.
            const hex = lower.slice(2);
            return this.parseHex(hex.slice(2) + hex.slice(0, 2), token, 8);
        }
        if (lower.startsWith('#')) {
            let hex = lower.slice(1);
            if (hex.length === 3 || hex.length === 4)
                hex = [...hex].map(c => c + c).join('');
            return this.parseHex(hex, token, hex.length === 8 ? 8 : 6);
        }
        throw new InvalidGradientError(`"${token}" não é uma cor nem um ângulo válido.`);
    }

    private parseHex(hex: string, token: string, length: 6 | 8): Rgba {
        if (!new RegExp(`^[0-9a-f]{${length}}$`).test(hex))
            throw new InvalidGradientError(`"${token}" não é uma cor hexadecimal válida.`);
        const channel = (index: number): number => Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16) / 255;
        return {
            red: channel(0),
            green: channel(1),
            blue: channel(2),
            alpha: length === 8 ? channel(3) : 1,
        };
    }

    private parseDecimalChannels(body: string, token: string): Rgba {
        const parts = body.split(',').map(part => Number.parseFloat(part.trim()));
        if (parts.length < 3 || parts.length > 4 || parts.some(part => Number.isNaN(part)))
            throw new InvalidGradientError(`"${token}" não é uma cor válida.`);
        const [red = 0, green = 0, blue = 0, alpha = 1] = parts;
        return {
            red: this.clamp(red / 255),
            green: this.clamp(green / 255),
            blue: this.clamp(blue / 255),
            alpha: this.clamp(alpha),
        };
    }

    private normalizeAngle(angle: number): number {
        return ((angle % 360) + 360) % 360;
    }

    private clamp(value: number): number {
        return Math.min(1, Math.max(0, value));
    }
}
