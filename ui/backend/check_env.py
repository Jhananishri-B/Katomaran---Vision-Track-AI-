import sys, platform, json
import onnxruntime as ort
print('Python version:', sys.version.split()[0])
print('Platform:', platform.platform())
print('ONNX Runtime version:', ort.__version__)
print('Available providers:', ort.get_available_providers())
# Print session options defaults
opts = ort.SessionOptions()
print('SessionOptions.intra_op_num_threads:', opts.intra_op_num_threads)
print('SessionOptions.inter_op_num_threads:', opts.inter_op_num_threads)
