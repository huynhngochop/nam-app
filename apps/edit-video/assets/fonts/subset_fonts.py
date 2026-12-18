# Cắt phông còn Latin + tiếng Việt, bỏ hinting (Android vẽ tốt không cần). Phông có Reserved Font Name giữ nguyên.
import sys, os
from fontTools import subset
from fontTools.ttLib import TTFont
src, dst = sys.argv[1], sys.argv[2]
UNI = ('U+0000-00FF,U+0100-017F,U+01A0-01A1,U+01AF-01B0,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,'
       'U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+2000-206F,U+2074,U+20AB,U+20AC,U+2122,'
       'U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD')
total_a = total_b = 0
for f in sorted(os.listdir(src)):
    if not f.endswith('.ttf'): continue
    a = os.path.join(src, f); b = os.path.join(dst, f)
    t = TTFont(a, lazy=True)
    n = t['name']
    rfn = 'Reserved' in (n.getDebugName(0) or '') + (n.getDebugName(13) or '')
    t.close()
    if rfn:
        with open(a, 'rb') as i, open(b, 'wb') as o: o.write(i.read())
    else:
        opts = subset.Options()
        opts.layout_features = ['*']
        opts.name_IDs = ['*']
        opts.name_languages = ['*']
        opts.hinting = False
        opts.notdef_outline = True
        opts.unicodes = subset.parse_unicodes(UNI)
        font = subset.load_font(a, opts)
        s = subset.Subsetter(opts)
        s.populate(unicodes=opts.unicodes)
        s.subset(font)
        subset.save_font(font, b, opts)
    sa, sb = os.path.getsize(a), os.path.getsize(b)
    total_a += sa; total_b += sb
    print(f, sa, sb, 'RFN' if rfn else '')
print('total', total_a, total_b)
