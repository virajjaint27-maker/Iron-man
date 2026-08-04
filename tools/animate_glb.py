import json, struct, math, sys

def create_animated_glb(in_path, out_path):
    with open(in_path, 'rb') as f:
        magic, version, total_length = struct.unpack('<III', f.read(12))
        json_chunk_len, json_chunk_type = struct.unpack('<II', f.read(8))
        json_bytes = f.read(json_chunk_len)
        bin_chunk_len, bin_chunk_type = struct.unpack('<II', f.read(8))
        bin_bytes = f.read(bin_chunk_len)

    gltf = json.loads(json_bytes.decode('utf-8'))

    # Ensure buffers exists
    buffer_len = len(bin_bytes)
    
    # We will generate keyframe data for 5 animation clips targeting Node 0 (Sketchfab_model)
    # Let's generate binary float arrays for time (INPUT) and rotation quaternions / translation vec3 (OUTPUT)
    new_binary_data = bytearray()

    def add_buffer_view(data, target=None):
        nonlocal buffer_len
        # align to 4 bytes
        pad = (4 - (len(new_binary_data) % 4)) % 4
        new_binary_data.extend(b'\x00' * pad)
        offset = buffer_len + len(new_binary_data)
        new_binary_data.extend(data)
        bv = {
            "buffer": 0,
            "byteOffset": offset,
            "byteLength": len(data)
        }
        gltf.setdefault("bufferViews", []).append(bv)
        return len(gltf["bufferViews"]) - 1

    def add_accessor(bv_idx, count, type_str, comp_type, min_val=None, max_val=None):
        acc = {
            "bufferView": bv_idx,
            "byteOffset": 0,
            "componentType": comp_type,
            "count": count,
            "type": type_str
        }
        if min_val is not None:
            acc["min"] = min_val
        if max_val is not None:
            acc["max"] = max_val
        gltf.setdefault("accessors", []).append(acc)
        return len(gltf["accessors"]) - 1

    def make_euler_to_quat(roll, pitch, yaw):
        # roll (Z), pitch (X), yaw (Y) in radians
        cy = math.cos(yaw * 0.5)
        sy = math.sin(yaw * 0.5)
        cp = math.cos(pitch * 0.5)
        sp = math.sin(pitch * 0.5)
        cr = math.cos(roll * 0.5)
        sr = math.sin(roll * 0.5)
        qw = cr * cp * cy + sr * sp * sy
        qx = sr * cp * cy - cr * sp * sy
        qy = cr * sp * cy + sr * cp * sy
        qz = cr * cp * sy - sr * sp * cy
        return [qx, qy, qz, qw]

    # Animation 1: Hover (smooth vertical float + gentle pitch breathe over 2.0s)
    # Time: 0.0, 0.5, 1.0, 1.5, 2.0 (5 frames)
    times_hover = [0.0, 0.5, 1.0, 1.5, 2.0]
    t_data_h = struct.pack('<5f', *times_hover)
    bv_th = add_buffer_view(t_data_h)
    acc_th = add_accessor(bv_th, 5, "SCALAR", 5126, [0.0], [2.0])

    # Rotations for Hover
    quats_h = [
        make_euler_to_quat(0, 0, 0),
        make_euler_to_quat(0.05, 0, 0),
        make_euler_to_quat(0, 0, 0),
        make_euler_to_quat(-0.05, 0, 0),
        make_euler_to_quat(0, 0, 0),
    ]
    flat_q_h = [v for q in quats_h for v in q]
    q_data_h = struct.pack('<20f', *flat_q_h)
    bv_qh = add_buffer_view(q_data_h)
    acc_qh = add_accessor(bv_qh, 5, "VEC4", 5126, [-1.0]*4, [1.0]*4)

    # Translations for Hover
    trans_h = [
        [0.0, 0.0, 0.0],
        [0.0, 15.0, 0.0],
        [0.0, 0.0, 0.0],
        [0.0, -15.0, 0.0],
        [0.0, 0.0, 0.0]
    ]
    flat_t_h = [v for t in trans_h for v in t]
    t_data_h2 = struct.pack('<15f', *flat_t_h)
    bv_th2 = add_buffer_view(t_data_h2)
    acc_th2 = add_accessor(bv_th2, 5, "VEC3", 5126, [-15.0]*3, [15.0]*3)

    # Animation 2: BankLeft (roll left 40 deg, yaw left 15 deg)
    times_bl = [0.0, 0.5, 1.0]
    t_data_bl = struct.pack('<3f', *times_bl)
    bv_tbl = add_buffer_view(t_data_bl)
    acc_tbl = add_accessor(bv_tbl, 3, "SCALAR", 5126, [0.0], [1.0])

    quats_bl = [
        make_euler_to_quat(0, 0, 0),
        make_euler_to_quat(0, -0.6, 0.25),
        make_euler_to_quat(0, -0.6, 0.25)
    ]
    q_data_bl = struct.pack('<12f', *[v for q in quats_bl for v in q])
    bv_qbl = add_buffer_view(q_data_bl)
    acc_qbl = add_accessor(bv_qbl, 3, "VEC4", 5126, [-1.0]*4, [1.0]*4)

    # Animation 3: BankRight (roll right 40 deg, yaw right 15 deg)
    quats_br = [
        make_euler_to_quat(0, 0, 0),
        make_euler_to_quat(0, 0.6, -0.25),
        make_euler_to_quat(0, 0.6, -0.25)
    ]
    q_data_br = struct.pack('<12f', *[v for q in quats_br for v in q])
    bv_qbr = add_buffer_view(q_data_br)
    acc_qbr = add_accessor(bv_qbr, 3, "VEC4", 5126, [-1.0]*4, [1.0]*4)

    # Animation 4: Boost (tilt forward into aerodynamic supersonic pose)
    quats_bst = [
        make_euler_to_quat(0, 0, 0),
        make_euler_to_quat(0.45, 0, 0),
        make_euler_to_quat(0.45, 0, 0)
    ]
    q_data_bst = struct.pack('<12f', *[v for q in quats_bst for v in q])
    bv_qbst = add_buffer_view(q_data_bst)
    acc_qbst = add_accessor(bv_qbst, 3, "VEC4", 5126, [-1.0]*4, [1.0]*4)

    # Animation 5: BarrelRoll (360 deg spin around Z/Y axis over 1.0s)
    times_brl = [0.0, 0.25, 0.5, 0.75, 1.0]
    t_data_brl = struct.pack('<5f', *times_brl)
    bv_tbrl = add_buffer_view(t_data_brl)
    acc_tbrl = add_accessor(bv_tbrl, 5, "SCALAR", 5126, [0.0], [1.0])

    quats_brl = [
        make_euler_to_quat(0, 0, 0),
        make_euler_to_quat(0, -1.5708, 0),
        make_euler_to_quat(0, -3.1416, 0),
        make_euler_to_quat(0, -4.7124, 0),
        make_euler_to_quat(0, -6.2832, 0)
    ]
    q_data_brl = struct.pack('<20f', *[v for q in quats_brl for v in q])
    bv_qbrl = add_buffer_view(q_data_brl)
    acc_qbrl = add_accessor(bv_qbrl, 5, "VEC4", 5126, [-1.0]*4, [1.0]*4)

    # Build animations array
    gltf["animations"] = [
        {
            "name": "Hover",
            "channels": [
                {"sampler": 0, "target": {"node": 0, "path": "rotation"}},
                {"sampler": 1, "target": {"node": 0, "path": "translation"}}
            ],
            "samplers": [
                {"input": acc_th, "interpolation": "LINEAR", "output": acc_qh},
                {"input": acc_th, "interpolation": "LINEAR", "output": acc_th2}
            ]
        },
        {
            "name": "BankLeft",
            "channels": [
                {"sampler": 0, "target": {"node": 0, "path": "rotation"}}
            ],
            "samplers": [
                {"input": acc_tbl, "interpolation": "LINEAR", "output": acc_qbl}
            ]
        },
        {
            "name": "BankRight",
            "channels": [
                {"sampler": 0, "target": {"node": 0, "path": "rotation"}}
            ],
            "samplers": [
                {"input": acc_tbl, "interpolation": "LINEAR", "output": acc_qbr}
            ]
        },
        {
            "name": "Boost",
            "channels": [
                {"sampler": 0, "target": {"node": 0, "path": "rotation"}}
            ],
            "samplers": [
                {"input": acc_tbl, "interpolation": "LINEAR", "output": acc_qbst}
            ]
        },
        {
            "name": "BarrelRoll",
            "channels": [
                {"sampler": 0, "target": {"node": 0, "path": "rotation"}}
            ],
            "samplers": [
                {"input": acc_tbrl, "interpolation": "LINEAR", "output": acc_qbrl}
            ]
        }
    ]

    # Combine binary buffers
    combined_bin = bin_bytes + bytes(new_binary_data)
    gltf["buffers"][0]["byteLength"] = len(combined_bin)

    # Encode JSON
    new_json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    pad_len = (4 - (len(new_json_bytes) % 4)) % 4
    new_json_bytes += b' ' * pad_len

    with open(out_path, 'wb') as out_f:
        out_f.write(struct.pack('<I', 0x46546C67)) # magic
        out_f.write(struct.pack('<I', 2))          # version
        total_len = 12 + 8 + len(new_json_bytes) + 8 + len(combined_bin)
        out_f.write(struct.pack('<I', total_len))
        out_f.write(struct.pack('<II', len(new_json_bytes), 0x4E4F534A))
        out_f.write(new_json_bytes)
        out_f.write(struct.pack('<II', len(combined_bin), 0x004E4942))
        out_f.write(combined_bin)

    print("Success! Created animated GLB at", out_path)

if __name__ == "__main__":
    create_animated_glb(sys.argv[1], sys.argv[2])
